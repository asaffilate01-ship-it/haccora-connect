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

type CheckoutSessionResult = { clientSecret: string } | { error: string };
type PortalSessionResult = { url: string } | { error: string };

class BillingReviewRequired extends Error {}

function lookupPrice(value: string): value is keyof typeof BILLING_PRICES {
  return Object.hasOwn(BILLING_PRICES, value);
}

function billingError(error: unknown) {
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
  .inputValidator((data: { priceId: string; returnUrl: string }) => {
    if (!lookupPrice(data.priceId)) throw new Error("Unknown plan");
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
      const plan = BILLING_PRICES[data.priceId].plan;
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
      const customerId = await resolveOrCreateCustomer(
        stripe,
        organizationId,
        subscription.provider_customer_id,
      );
      const subscriptions = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 100,
      });
      if (
        subscriptions.has_more ||
        subscriptions.data.some((item) => !["canceled", "incomplete_expired"].includes(item.status))
      ) {
        throw new BillingReviewRequired(
          "A provider subscription already exists. Manage billing instead.",
        );
      }
      const open = await stripe.checkout.sessions.list({
        customer: customerId,
        status: "open",
        limit: 1,
      });
      if (open.data.length || open.has_more) {
        const pending = open.data[0];
        if (
          !open.has_more &&
          pending?.status === "open" &&
          pending.mode === "subscription" &&
          pending.client_reference_id === organizationId &&
          pending.metadata?.organization_id === organizationId &&
          pending.metadata?.haccora_plan === plan &&
          pending.client_secret
        ) {
          return { clientSecret: pending.client_secret };
        }
        throw new BillingReviewRequired(
          "A different checkout is already open. Complete it or wait for expiry.",
        );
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
          idempotencyKey: `haccora-checkout-v2-${organizationId}-${new Date().toISOString().slice(0, 10)}`,
        },
      );
      if (!session.client_secret || session.status !== "open") {
        throw new BillingReviewRequired(
          "Checkout is not open. Check existing billing before retrying.",
        );
      }
      return { clientSecret: session.client_secret };
    } catch (error) {
      return { error: billingError(error) };
    }
  });

export const createPortalSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { returnUrl?: string }) => data)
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
