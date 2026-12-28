import { EmbeddedCheckoutProvider, EmbeddedCheckout } from "@stripe/react-stripe-js";
import { useEffect, useState } from "react";
import { getStripe } from "@/lib/stripe";
import { createCheckoutSession } from "@/utils/payments.functions";

// Queue this tab's selections. Other tabs and devices are coordinated by the server.
let pending = Promise.resolve();
const interrupted = "Check your connection and review any recent payment before trying again.";
type Result = Awaited<ReturnType<typeof createCheckoutSession>>;

// A lost response must not block the whole tab. A timeout says nothing about
// whether Stripe accepted the operation, so never replay a switch automatically.
async function requestCheckout(options: Parameters<typeof createCheckoutSession>[0]) {
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(interrupted)), 45_000);
  });
  try {
    return await Promise.race([createCheckoutSession(options), timeout]);
  } finally {
    window.clearTimeout(timer);
  }
}

export function StripeEmbeddedCheckout({
  priceId,
  returnUrl,
}: {
  priceId: string;
  returnUrl?: string;
}) {
  const [attempt, retry] = useState<{ replaceSessionId?: string }>({});
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let current = true;
    setResult(null);
    pending = pending
      .then(async () => {
        if (!current) return;
        const response = await requestCheckout({
          data: { priceId, returnUrl: returnUrl || window.location.href, ...attempt },
        });
        if (!current) return;
        setResult(response);
      })
      .catch(() => {
        if (current) setResult({ error: interrupted });
      });
    return () => {
      current = false;
    };
  }, [priceId, returnUrl, attempt]);

  // A returning tab may have been replaced elsewhere. This check can never
  // start a checkout, expire one or automatically switch the displayed plan.
  const sessionId = result && "sessionId" in result ? result.sessionId : null;
  useEffect(() => {
    if (!sessionId) return;
    let current = true;
    let checking = false;
    async function verify() {
      if (document.hidden || checking || !sessionId) return;
      checking = true;
      try {
        const response = await requestCheckout({
          data: {
            priceId,
            returnUrl: returnUrl || window.location.href,
            verifySessionId: sessionId,
          },
        });
        if (current && "error" in response) setResult({ error: response.error });
      } catch {
        if (current) setResult({ error: interrupted });
      } finally {
        checking = false;
      }
    }
    window.addEventListener("focus", verify);
    window.addEventListener("pageshow", verify);
    document.addEventListener("visibilitychange", verify);
    return () => {
      current = false;
      window.removeEventListener("focus", verify);
      window.removeEventListener("pageshow", verify);
      document.removeEventListener("visibilitychange", verify);
    };
  }, [priceId, returnUrl, sessionId]);

  if (result && "error" in result)
    return (
      <div role="alert">
        <p>{result.error}</p>
        <button
          className="btn-secondary mt-3 min-h-12"
          onClick={() =>
            retry(result.replaceSessionId ? { replaceSessionId: result.replaceSessionId } : {})
          }
        >
          {result.replaceSessionId ? "Switch to selected plan" : "Check again"}
        </button>
      </div>
    );
  if (!result) return <p role="status">Checking the selected plan with Stripe…</p>;
  return (
    <div id="checkout">
      <EmbeddedCheckoutProvider
        stripe={getStripe()}
        options={{ clientSecret: result.clientSecret }}
      >
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
