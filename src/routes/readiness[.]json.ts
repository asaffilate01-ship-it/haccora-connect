import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { getPublicSupabaseConfig } from "@/integrations/supabase/config";
import { PUBLIC_LAUNCH_READINESS } from "@/lib/public-config";
import { RELEASE_SHA, SOURCE_DIGEST } from "@/lib/release";

function configured(value: string | undefined) {
  return Boolean(value?.trim()) && !/(replace|example|your[_-]?project|set[_-]?with)/i.test(value!);
}

function lovablePaymentsReady() {
  return (
    process.env.PAYMENTS_RUNTIME_PROVIDER === "lovable" &&
    process.env.PAYMENTS_ENVIRONMENT === "live" &&
    process.env.VITE_PAYMENTS_CLIENT_TOKEN?.startsWith("pk_live_") === true &&
    configured(process.env.STRIPE_LIVE_API_KEY) &&
    configured(process.env.LOVABLE_API_KEY) &&
    /^whsec_[A-Za-z0-9_]+$/.test(process.env.PAYMENTS_LIVE_WEBHOOK_SECRET?.trim() ?? "")
  );
}

function hasValidHttpsOrigin(value: string | undefined) {
  try {
    const url = new URL((value ?? "").trim());
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.pathname === "/" || url.pathname === "")
    );
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/readiness.json")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const canonical =
          new URL(request.url).origin === "https://haccora.co.uk"
            ? "https://haccora.co.uk"
            : undefined;
        const checks = {
          authentication: getPublicSupabaseConfig().configured,
          marketingOrigin: hasValidHttpsOrigin(process.env.PUBLIC_MARKETING_URL ?? canonical),
          applicationOrigin: hasValidHttpsOrigin(process.env.PUBLIC_APP_URL),
          legalIdentity: PUBLIC_LAUNCH_READINESS.legalIdentityComplete,
          legalApproval: PUBLIC_LAUNCH_READINESS.legalPublishReady,
          support: PUBLIC_LAUNCH_READINESS.supportConfigured,
          statusPage: PUBLIC_LAUNCH_READINESS.statusConfigured,
          browserPush: PUBLIC_LAUNCH_READINESS.browserPushConfigured,
          payments: lovablePaymentsReady(),
        };
        const publicWebReady = Object.values(checks).every(Boolean);

        return Response.json(
          {
            status: publicWebReady ? "ready" : "action_required",
            service: "haccora-web",
            release: RELEASE_SHA,
            sourceDigest: SOURCE_DIGEST,
            publicWebReady,
            checks,
          },
          {
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          },
        );
      },
    },
  },
});
