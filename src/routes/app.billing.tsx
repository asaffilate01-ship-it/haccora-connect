import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, CreditCard, ExternalLink, Loader2, ShieldCheck, Users, MapPin } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/haccora-client";
import { useAuth } from "@/lib/auth";
import { isTrainingHost } from "@/lib/training-host";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { StripeEmbeddedCheckout } from "@/components/StripeEmbeddedCheckout";
import { HACCORA_PRICE_IDS, paymentsConfigured } from "@/lib/stripe";
import { createPortalSession } from "@/utils/payments.functions";
import {
  COMMERCIAL_PLANS,
  commercialPlanName,
  formatPlanPrice,
  hasPlannedStandardRate,
} from "@/lib/commercial-plans";

export const Route = createFileRoute("/app/billing")({ component: BillingPage });

type Subscription = {
  plan: string;
  status: string;
  seats: number;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  grace_ends_at: string | null;
  payment_failed_at: string | null;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
};

function BillingPage() {
  const { user } = useAuth();
  return <CompanyBilling key={JSON.stringify([user?.id, user?.organizationId, user?.role])} />;
}
function CompanyBilling() {
  const { user } = useAuth();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<keyof typeof HACCORA_PRICE_IDS | null>(null);
  useEffect(() => {
    let current = true;
    setSubscription(null);
    setCheckoutPlan(null);
    setLoaded(false);
    setLoadFailed(false);
    if (!user?.organizationId || user.role !== "owner") return;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("subscriptions")
          .select(
            "plan,status,seats,current_period_end,cancel_at_period_end,grace_ends_at,payment_failed_at,provider_customer_id,provider_subscription_id",
          )
          .eq("organization_id", user.organizationId!)
          .maybeSingle();
        if (error || !data) throw new Error("Billing record unavailable");
        if (current) setSubscription(data);
      } catch {
        if (current) setLoadFailed(true);
      } finally {
        if (current) setLoaded(true);
      }
    })();
    return () => {
      current = false;
    };
  }, [user?.id, user?.organizationId, user?.role]);
  const openPortal = async () => {
    setBusy("portal");
    try {
      const result = await createPortalSession({
        data: {
          returnUrl: `${window.location.origin}/app/billing`,
        },
      });
      if ("error" in result) throw new Error(result.error);
      window.open(result.url, "_blank", "noopener");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Billing request failed.");
    } finally {
      setBusy(null);
    }
  };
  const startCheckout = (plan: keyof typeof HACCORA_PRICE_IDS) => {
    if (!paymentsConfigured()) {
      toast.error("Payments are not configured for this build yet.");
      return;
    }
    if (
      checkoutPlan &&
      checkoutPlan !== plan &&
      !window.confirm(
        `Switch from ${commercialPlanName(checkoutPlan)} to ${commercialPlanName(plan)}? The old unpaid checkout will close. Enter payment details again to subscribe.`,
      )
    )
      return;
    setCheckoutPlan(plan);
    requestAnimationFrame(() => {
      const panel = document.getElementById("billing-checkout");
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "start" });
    });
  };

  const training = typeof window !== "undefined" && isTrainingHost(window.location.hostname);
  const canManageBilling = user?.role === "owner" && !training && loaded && !loadFailed;
  const checkoutEnabled = canManageBilling && paymentsConfigured();
  const hasProviderSubscription = Boolean(subscription?.provider_subscription_id);
  return (
    <div className="p-5 md:p-10 space-y-6 max-w-5xl">
      {training ? (
        <p role="status" className="rounded-xl border border-border bg-secondary p-4 text-sm">
          Training mode: subscription records are fictional. Live checkout and billing changes are
          disabled.
        </p>
      ) : (
        <PaymentTestModeBanner />
      )}
      <div>
        <div className="eyebrow">{"Subscription"}</div>
        <h1 className="mt-1 text-3xl md:text-4xl">{"Plan & billing"}</h1>
        <p className="mt-1 text-muted-foreground">
          {"Entitlements come only from verified provider events."}
        </p>
      </div>
      {canManageBilling && !checkoutEnabled && !hasProviderSubscription && (
        <section className="surface p-5" role="status">
          <h2 className="font-bold">Checkout is unavailable</h2>
          <p className="mt-2 text-sm">
            You can compare plans below. Your current plan has not changed.
          </p>
          <a href="/status" className="inline-flex min-h-11 items-center font-semibold underline">
            Check service status
          </a>
        </section>
      )}
      {loadFailed && (
        <p role="alert" className="surface p-4 text-sm">
          Billing evidence is unavailable. Checkout is disabled until it can be confirmed.
        </p>
      )}
      <div className="grid gap-5 md:grid-cols-[0.8fr_1.2fr]">
        <section className="surface p-6">
          <CreditCard size={22} />
          <div className="mt-4 text-xs font-black uppercase tracking-widest text-muted-foreground">
            {"Current plan"}
          </div>
          <div className="mt-1 font-display text-3xl capitalize">
            {subscription ? commercialPlanName(subscription.plan) : "Unavailable"}
          </div>
          <div className="mt-2 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-bold capitalize">
            {subscription?.status ?? (loaded ? "Not confirmed" : "Loading")}
          </div>
          <div className="mt-4 text-sm text-muted-foreground">
            {subscription?.current_period_end
              ? `${"Period ends"} ${new Date(subscription.current_period_end).toLocaleDateString("en-GB")}`
              : "No paid period yet."}
          </div>
          {subscription?.status === "past_due" && subscription.grace_ends_at && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
              Payment is overdue. Existing access continues until{" "}
              {new Date(subscription.grace_ends_at).toLocaleDateString("en-GB")}, but new users and
              premises are blocked. Use Manage billing to restore the account.
            </div>
          )}
        </section>
        <section className="surface p-6">
          <ShieldCheck size={22} />
          <div className="mt-4 font-display text-2xl">Secure subscription management</div>
          <ul className="mt-4 space-y-2 text-sm">
            {[
              "GBP billing and VAT-ready invoices",
              "Limits enforced server-side",
              "Verified Stripe events control access",
              "No card details stored by Haccora",
            ].map((item) => (
              <li key={item}>
                <Check className="mr-2 inline text-success" size={15} />
                {item}
              </li>
            ))}
          </ul>
          {canManageBilling && subscription?.provider_customer_id && (
            <button
              disabled={!!busy}
              onClick={() => void openPortal()}
              className="mt-6 min-h-11 rounded-xl border border-border px-4 text-sm font-bold"
            >
              {busy === "portal" ? (
                <Loader2 className="inline animate-spin" />
              ) : (
                <>
                  {"Manage billing"} <ExternalLink className="ml-1 inline" size={13} />
                </>
              )}
            </button>
          )}
        </section>
      </div>
      <section>
        <h2 className="font-display text-2xl">Plans and subscription options</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Existing contracts are unchanged. Planned standard prices and franchise estimates are not
          automatic checkout charges. Confirm the agreed offer before subscribing.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {COMMERCIAL_PLANS.map((plan) => (
            <article
              key={plan.code}
              className={`surface p-5 ${subscription?.plan === plan.code ? "ring-2 ring-primary" : ""}`}
            >
              <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                {plan.name}
              </div>
              <div className="mt-2 text-3xl font-black">
                {formatPlanPrice(plan.pricePence)}
                {plan.pricePence !== null && (
                  <span className="text-xs font-medium text-muted-foreground"> / month + VAT</span>
                )}
              </div>
              {hasPlannedStandardRate(plan) && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Current founding offer · planned standard {formatPlanPrice(plan.standardPence)}
                  /month
                </p>
              )}
              {plan.code === "franchise" && (
                <p className="mt-2 text-xs text-muted-foreground">Indicative, quote only.</p>
              )}
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <Users size={14} /> {plan.seats}
                </div>
                <div className="flex items-center gap-2">
                  <MapPin size={14} /> {plan.sites}
                </div>
              </div>
              {plan.checkout && checkoutEnabled && !hasProviderSubscription && subscription && (
                <button
                  disabled={!!busy}
                  onClick={() => startCheckout(plan.code as keyof typeof HACCORA_PRICE_IDS)}
                  className="btn-alert-solid mt-5 min-h-11 w-full text-sm"
                >
                  {checkoutPlan === plan.code
                    ? "View selected checkout"
                    : checkoutPlan
                      ? "Switch to " + plan.name
                      : "Start paid subscription"}
                </button>
              )}
              {!plan.checkout && !training && (
                <a
                  href={plan.code === "franchise" ? "/pricing#franchise-heading" : "/contact"}
                  className="btn-secondary mt-5 min-h-11 w-full"
                >
                  Review commercial quotation
                </a>
              )}
            </article>
          ))}
        </div>
      </section>
      {canManageBilling && checkoutPlan && (
        <section id="billing-checkout" tabIndex={-1} className="surface p-4 md:p-6 scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 aria-live="polite" className="font-display text-2xl">
              Secure checkout · {commercialPlanName(checkoutPlan)}
            </h2>
            <button
              onClick={() => setCheckoutPlan(null)}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold"
            >
              Close checkout
            </button>
          </div>
          <fieldset className="mt-5">
            <legend className="text-sm font-bold">
              Choose a monthly plan · prices exclude VAT
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {COMMERCIAL_PLANS.filter((p) => p.checkout).map((p) => (
                <button
                  key={p.code}
                  type="button"
                  aria-pressed={checkoutPlan === p.code}
                  disabled={!!busy}
                  className="flex min-h-14 flex-wrap items-center justify-between gap-1 rounded-xl border border-border px-4 py-3 text-sm font-bold aria-pressed:border-primary aria-pressed:bg-primary/10"
                  onClick={() => startCheckout(p.code as keyof typeof HACCORA_PRICE_IDS)}
                >
                  <span>{p.name}</span>
                  <span>{formatPlanPrice(p.pricePence)}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-sm">
            Switching closes the previous unpaid checkout. You pay only when you confirm payment.
            Closing this panel lets you resume later.
          </p>
          <div className="mt-4">
            <StripeEmbeddedCheckout
              key={checkoutPlan}
              priceId={HACCORA_PRICE_IDS[checkoutPlan]}
              returnUrl={`${typeof window === "undefined" ? "" : window.location.origin}/app/billing?checkout=complete`}
            />
          </div>
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        {"Payment details are processed by Stripe; Haccora does not store card numbers."}
      </p>
      <BusinessServicePrompt
        services={["taxnuvia", "insure360", "veyumo"]}
        title="Finance and business essentials"
      />
    </div>
  );
}
