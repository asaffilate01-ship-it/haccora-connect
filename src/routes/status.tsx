import { PublicHeader, PublicFooter } from "@/components/MarketingShell";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { ArrowLeft, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/status")({
  head: () => ({
    meta: [{ title: "Service status — Haccora" }, { name: "robots", content: "noindex, follow" }],
  }),
  component: ServiceStatus,
});

type Result = { web: boolean; billing: boolean | null; time: string };
async function read(path: string, signal: AbortSignal) {
  const response = await fetch(path, {
    signal,
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok) throw Error("Check failed");
  const value = await response.json();
  if (value?.service !== "haccora-web") throw Error("Unknown service");
  return value;
}
function ServiceStatus() {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 8000);
    void Promise.allSettled([
      read("/health.json", controller.signal),
      read("/readiness.json", controller.signal),
    ]).then(([health, ready]) => {
      clearTimeout(timeout);
      if (!active) return;
      const payments = ready.status === "fulfilled" ? ready.value.checks?.payments : null;
      setResult({
        web: health.status === "fulfilled" && health.value.status === "ok",
        billing: typeof payments === "boolean" ? payments : null,
        time: new Date().toLocaleTimeString("en-GB", {
          timeZone: "Europe/London",
        }),
      });
    });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);
  return (
    <>
      <PublicHeader />
      <main className="min-h-screen bg-[#f6f4ef] text-black px-5 py-8">
        <div className="mx-auto max-w-2xl">
          <Link to="/help" className="flex gap-2 items-center font-bold min-h-12">
            <ArrowLeft size={18} />
            Help Centre
          </Link>
          <h1 className="mt-12 text-4xl font-black tracking-tight">Service status</h1>
          <p className="my-4 text-black/70">
            A check from this device. This covers website access and checkout configuration. It
            cannot confirm a payment or whether a kitchen record has synced.
          </p>
          <section
            aria-live="polite"
            aria-busy={!result}
            className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm"
          >
            <dl className="divide-y divide-black/10">
              {[
                [
                  "Website",
                  !result ? "Checking…" : result.web ? "Responding" : "Unable to reach website",
                ],
                [
                  "Live checkout",
                  !result
                    ? "Checking…"
                    : result.billing === null
                      ? "Unable to verify"
                      : result.billing
                        ? "Configured"
                        : "Unavailable",
                ],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-wrap justify-between gap-2 py-4">
                  <dt className="font-bold">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">
                {result ? "Checked at " + result.time + " UK time" : "Checking services…"}
              </span>
              <button
                type="button"
                disabled={!result}
                className="flex min-h-12 items-center gap-2 rounded-xl bg-black px-5 font-bold text-white disabled:opacity-60"
                onClick={() => {
                  setResult(null);
                  refresh((x) => x + 1);
                }}
              >
                <RefreshCw size={16} />
                Check again
              </button>
            </div>
          </section>
          <p className="mt-8">
            Missing a payment confirmation? Check your billing history before trying again.
          </p>
          <div className="flex flex-wrap gap-5">
            <Link className="inline-flex min-h-12 items-center font-bold underline" to="/contact">
              Contact support
            </Link>
            <Link className="inline-flex min-h-12 items-center font-bold underline" to="/">
              Back to Haccora
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}
