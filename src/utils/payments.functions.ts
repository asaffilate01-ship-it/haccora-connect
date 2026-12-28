import { checkoutDecision, checkoutKey } from "@/lib/checkout-switch";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/haccora-auth-middleware";
import { createStripeClient, getConfiguredStripeEnvironment } from "@/lib/stripe.server";
import type Stripe from "stripe";
import {
  BILLING_PRICES,
  approvedCheckoutPrice,
  billingOwnerScope,
  stripeCustomerMatches,
  stripePriceMatches,
} from "@/lib/billing-boundary";

type CheckoutRequest = {
  priceId: string;
  returnUrl: string;
  replaceSessionId?: string;
  verifySessionId?: string;
};
type CheckoutSessionResult =
  { clientSecret: string; sessionId: string } | { error: string; replaceSessionId?: string };

type PortalSessionResult = { url: string } | { error: string };

class BillingReviewRequired extends Error {}

function checkoutChanged(): never {
  throw new BillingReviewRequired(
    "Checkout changed. Check billing for a completed payment before selecting your plan again.",
  );
}

function lookupPrice(value: string): value is keyof typeof BILLING_PRICES {
  return Object.hasOwn(BILLING_PRICES, value);
}

function billingError(error: unknown) {
  if (error && typeof error === "object") {
    const { code, type } = error as { code?: string; type?: string };
    if (code === "idempotency_key_in_use" || type === "StripeIdempotencyError")
      return "Another checkout request is in progress or has already finished. Check billing before trying again.";
  }
  return error instanceof BillingReviewRequired
    ? error.message
    : "Billing could not be confirmed. Please contact Haccora support before retrying.";
}

function safeBillingReturnUrl(returnUrl?: string): string {
  const applicationUrl = process.env.PUBLIC_APP_URL?.trim();
  if (!applicationUrl) throw new Error("PUBLIC_APP_URL is not configured");

  const application = new URL(applicationUrl);
  const candidate = new URL(returnUrl ?? "/app/billing", application);
  if (candidate.origin !== application.origin) {
    throw new Error("Billing return URL must use the configured application origin.");
  }
  if (candidate.pathname !== "/app/billing" && candidate.pathname !== "/account-status") {
    throw new Error("Invalid billing return path.");
  }
  return new URL("/app/billing", application).toString();
}

async function requireBillingOwner(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("get_my_context");
  const organizationId = billingOwnerScope(data);
  if (error || !organizationId) {
    throw new BillingReviewRequired("Select a company where you are an active owner.");
  }
  const { data: membership, error: membershipError } = await context.supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("organization_id", organizationId)
    .eq("user_id", context.userId)
    .eq("role", "owner")
    .eq("status", "active")
    .maybeSingle();
  if (membershipError || membership?.organization_id !== organizationId) {
    throw new BillingReviewRequired("The selected company owner could not be confirmed.");
  }
  const { data: subscription, error: subscriptionError } = await context.supabase
    .from("subscriptions")
    .select("provider_customer_id,provider_subscription_id,plan,status,contract_mrr_pence")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (subscriptionError || !subscription) {
    throw new BillingReviewRequired("An approved subscription record is required.");
  }
  return { organizationId, subscription, serviceStatus: data.service_status };
}

async function resolveOrCreateCustomer(
  stripe: Stripe,
  organizationId: string,
  customerId: string | null,
  allowCreate = true,
): Promise<string> {
  if (customerId) {
    if (!/^cus_[A-Za-z0-9]+$/.test(customerId)) {
      throw new BillingReviewRequired("This company has a different billing provider.");
    }
    const customer = await stripe.customers.retrieve(customerId);
    if (!stripeCustomerMatches(customer, organizationId)) {
      throw new BillingReviewRequired("Existing billing customer needs company verification.");
    }
    return customer.id;
  }
  const found = await stripe.customers.search({
    query: `metadata['organization_id']:'${organizationId}'`,
    limit: 2,
  });
  if (found.data.length > 1 || found.has_more) {
    throw new BillingReviewRequired("Multiple billing customers require reconciliation.");
  }
  if (found.data[0]) {
    if (!stripeCustomerMatches(found.data[0], organizationId)) {
      throw new BillingReviewRequired("Billing customer ownership could not be confirmed.");
    }
    return found.data[0].id;
  }
  if (!allowCreate) checkoutChanged();
  const customer = await stripe.customers.create(
    { metadata: { organization_id: organizationId } },
    { idempotencyKey: `haccora-company-v2-${organizationId}` },
  );
  if (!stripeCustomerMatches(customer, organizationId)) {
    throw new BillingReviewRequired("Billing customer ownership could not be confirmed.");
  }
  return customer.id;
}

export const createCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: CheckoutRequest) => {
    if (!lookupPrice(data.priceId)) throw new Error("Unknown plan");
    for (const id of [data.replaceSessionId, data.verifySessionId]) {
      if (id !== undefined && (typeof id !== "string" || !/^cs_[a-zA-Z0-9_]{1,252}$/.test(id)))
        throw new Error("Invalid checkout session");
    }
    if (data.replaceSessionId && data.verifySessionId) throw new Error("Invalid checkout action");
    return data;
  })
  .handler(async ({ data, context }): Promise<CheckoutSessionResult> => {
    try {
      const { organizationId, subscription, serviceStatus } = await requireBillingOwner(context);
      if (serviceStatus !== "active" || subscription.provider_subscription_id) {
        throw new BillingReviewRequired(
          "Manage the existing subscription through billing support or the portal.",
        );
      }
      if (!lookupPrice(data.priceId)) throw new BillingReviewRequired("Unknown plan.");
      if (!approvedCheckoutPrice(subscription, data.priceId)) {
        throw new BillingReviewRequired(
          "A negotiated contract requires a reviewed billing change.",
        );
      }
      const priceId = data.priceId;
      const plan = BILLING_PRICES[priceId].plan;
      const stripe = createStripeClient(getConfiguredStripeEnvironment());
      const prices = await stripe.prices.list({
        lookup_keys: [data.priceId],
        active: true,
        limit: 2,
      });
      const stripePrice = prices.data[0];
      if (
        prices.data.length !== 1 ||
        prices.has_more ||
        !stripePriceMatches(stripePrice, data.priceId)
      ) {
        throw new BillingReviewRequired(
          "The provider price does not match the published GBP monthly plan.",
        );
      }
      const returnUrl = safeBillingReturnUrl(data.returnUrl);
      const linkedCustomer = subscription.provider_customer_id;
      const customerId = await resolveOrCreateCustomer(
        stripe,
        organizationId,
        linkedCustomer,
        !data.verifySessionId && !data.replaceSessionId,
      );
      async function checkSubscriptions() {
        const subscriptions = await stripe.subscriptions.list({
          customer: customerId,
          status: "all",
          limit: 100,
        });
        if (
          subscriptions.has_more ||
          subscriptions.data.some(
            (item) => !["canceled", "incomplete_expired"].includes(item.status),
          )
        ) {
          throw new BillingReviewRequired(
            "A provider subscription already exists. Manage billing instead.",
          );
        }
        return subscriptions.data;
      }

      async function checkScope() {
        const scope = await requireBillingOwner(context);
        if (
          scope.organizationId !== organizationId ||
          scope.serviceStatus !== "active" ||
          scope.subscription.provider_subscription_id ||
          ((linkedCustomer || scope.subscription.provider_customer_id) &&
            scope.subscription.provider_customer_id !== customerId) ||
          !approvedCheckoutPrice(scope.subscription, priceId)
        )
          throw new BillingReviewRequired(
            "Your billing account changed. Refresh and review the current plan.",
          );
      }

      const sessions = stripe.checkout.sessions;
      async function onlyOpen() {
        const open = await stripe.checkout.sessions.list({
          customer: customerId,
          status: "open",
          limit: 2,
        });
        if (open.has_more || open.data.length > 1)
          throw new BillingReviewRequired("Multiple checkouts need billing review.");
        return open.data[0];
      }

      async function verifyItems(session: Stripe.Checkout.Session) {
        const items = await sessions.listLineItems(session.id, { limit: 2 });
        const line = items.data[0];
        const key = line?.price?.lookup_key;
        if (
          items.has_more ||
          items.data.length !== 1 ||
          line?.quantity !== 1 ||
          !key ||
          !lookupPrice(key) ||
          !stripePriceMatches(line.price, key) ||
          BILLING_PRICES[key].plan !== session.metadata?.haccora_plan ||
          (key === priceId && line.price?.id !== stripePrice.id)
        )
          throw new BillingReviewRequired("Existing checkout items need review.");
      }

      // POST responses can be historical idempotency replays. Never use their
      // secrets. Read the current session after checking owner and payment state.
      async function confirmedSecret(id: string) {
        const [open] = await Promise.all([onlyOpen(), checkScope(), checkSubscriptions()]);
        if (open?.id !== id) checkoutChanged();
        const current = await sessions.retrieve(id);
        if (
          current.id !== id ||
          checkoutDecision(current, organizationId, customerId, plan) !== "resume" ||
          !current.client_secret
        )
          checkoutChanged();
        return { clientSecret: current.client_secret, sessionId: id };
      }

      const [recent] = await Promise.all([
        sessions.list({ customer: customerId, limit: 1 }),
        checkSubscriptions(),
      ]);
      const latest = recent.data[0];
      const predecessor = latest?.id;
      const pending = await onlyOpen();
      const expected = data.verifySessionId ?? data.replaceSessionId;
      if (expected && pending?.id !== expected) checkoutChanged();
      if (pending) {
        if (pending.id !== predecessor || latest.status !== "open") checkoutChanged();
        const decision = checkoutDecision(pending, organizationId, customerId, plan);
        if (decision === "review")
          throw new BillingReviewRequired(
            "Check the existing payment with billing support before continuing.",
          );
        await verifyItems(pending);
        if (decision === "resume") return await confirmedSecret(pending.id);
        if (data.verifySessionId) checkoutChanged();
        await checkScope();
        // A retry or another device's initial selection is never consent to
        // expire a different checkout. Bind consent to the observed session.
        if (!data.replaceSessionId)
          return {
            error:
              "An unpaid checkout for another plan is open. Switching closes it on all devices. You will need to enter payment details again.",
            replaceSessionId: pending.id,
          };
        await checkSubscriptions();
        try {
          const expired = await sessions.expire(pending.id);
          if (
            expired.id !== pending.id ||
            expired.status !== "expired" ||
            expired.payment_status !== "unpaid" ||
            expired.subscription
          )
            checkoutChanged();
        } catch {
          checkoutChanged();
        }
      } else if (latest?.status === "open") {
        checkoutChanged();
      }

      const [previousSubscriptions, remaining] = await Promise.all([
        checkSubscriptions(),
        onlyOpen(),
        checkScope(),
      ]);
      if (remaining) checkoutChanged();
      // Both contenders must derive their key from the same, settled generation.
      // A missing subscription alone is not evidence that payment did not finish.
      const prior = (await sessions.list({ customer: customerId, limit: 1 })).data[0];
      if (prior?.id !== predecessor) checkoutChanged();
      if (prior) {
        const expired =
          prior.status === "expired" &&
          prior.payment_status === "unpaid" &&
          prior.subscription === null;
        const ended =
          prior.status === "complete" &&
          typeof prior.subscription === "string" &&
          previousSubscriptions.some((item) => item.id === prior.subscription);
        if (prior.customer !== customerId || (!expired && !ended)) checkoutChanged();
      }
      const session = await stripe.checkout.sessions.create(
        {
          line_items: [{ price: stripePrice!.id, quantity: 1 }],
          mode: "subscription",
          ui_mode: "embedded_page",
          return_url: returnUrl,
          customer: customerId,
          client_reference_id: organizationId,
          metadata: { organization_id: organizationId, haccora_plan: plan },
          subscription_data: { metadata: { organization_id: organizationId, haccora_plan: plan } },
          managed_payments: { enabled: true },
        } as Stripe.Checkout.SessionCreateParams,
        {
          idempotencyKey: checkoutKey(organizationId, customerId, predecessor),
        },
      );
      if (checkoutDecision(session, organizationId, customerId, plan) !== "resume")
        checkoutChanged();
      await verifyItems(session);
      return await confirmedSecret(session.id);
    } catch (error) {
      return { error: billingError(error) };
    }
  });

export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { returnUrl?: string }) => data)
  .handler(async ({ data, context }): Promise<PortalSessionResult> => {
    try {
      const { organizationId, subscription } = await requireBillingOwner(context);
      if (!subscription.provider_customer_id) {
        throw new BillingReviewRequired("No billing account found yet.");
      }
      const stripe = createStripeClient(getConfiguredStripeEnvironment());
      const customerId = await resolveOrCreateCustomer(
        stripe,
        organizationId,
        subscription.provider_customer_id,
      );
      const portal = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: safeBillingReturnUrl(data.returnUrl),
      });
      return { url: portal.url };
    } catch (error) {
      return { error: billingError(error) };
    }
  });
