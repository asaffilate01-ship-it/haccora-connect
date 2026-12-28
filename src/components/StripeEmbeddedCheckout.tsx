import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { useEffect, useState } from "react";
import { getStripe } from "@/lib/stripe";
import { createCheckoutSession } from "@/utils/payments.functions";

// Queue plan changes in this tab. Abandoned responses never mount a card form.
let pending = Promise.resolve();
export function StripeEmbeddedCheckout({
  priceId,
  returnUrl,
}: {
  priceId: string;
  returnUrl?: string;
}) {
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState("");
  useEffect(() => {
    let current = true;
    setError("");
    setSecret("");
    pending = pending
      .then(async () => {
        if (!current) return;
        const result = await createCheckoutSession({
          data: { priceId, returnUrl: returnUrl || window.location.href },
        });
        if (!current) return;
        if ("error" in result) setError(result.error);
        else if (result.clientSecret) setSecret(result.clientSecret);
        else setError("Checkout could not be confirmed.");
      })
      .catch(() => {
        if (current)
          setError(
            "Check your connection and retry. Review any recent payment before trying again.",
          );
      });
    return () => {
      current = false;
    };
  }, [priceId, returnUrl, attempt]);
  if (error)
    return (
      <div role="alert">
        <p>{error}</p>
        <button className="btn-secondary mt-3 min-h-12" onClick={() => retry((i) => i + 1)}>
          Check again
        </button>
      </div>
    );
  if (!secret) return <p role="status">Checking the selected plan with Stripe…</p>;
  return (
    <div id="checkout">
      <EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret: secret }}>
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
