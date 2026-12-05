import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { RELEASE_SHA, RELEASE_VERIFIED } from "./lib/release";
import { isTrainingHost, trainingServerRequestAllowed } from "./lib/training-host";
import { getPublicSupabaseConfig } from "./integrations/supabase/config";
import { handleTrainingSandbox } from "./lib/training-sandbox.server";
import trainingPage from "./lib/training-sandbox.html?raw";
import trainingCss from "./lib/training-sandbox.css?raw";
import trainingScript from "./lib/training-sandbox.js?raw";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

const PRIVATE_ROUTE_PREFIXES = [
  "/app",
  "/login",
  "/onboarding",
  "/platform",
  "/platform-prospects",
  "/platform-support",
  "/account-status",
  "/api",
];

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function withSecurityHeaders(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);
  const requestUrl = new URL(request.url);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    'camera=(self), geolocation=(self), microphone=(), payment=(self "https://js.stripe.com" "https://checkout.stripe.com"), usb=()',
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  headers.set("Cross-Origin-Resource-Policy", "same-site");
  if (RELEASE_VERIFIED) headers.set("X-Haccora-Release", RELEASE_SHA);
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' https://js.stripe.com https://checkout.stripe.com",
      "script-src-attr 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.stripe.com",
      "font-src 'self' data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://checkout.stripe.com https://m.stripe.network https://q.stripe.com",
      "frame-src https://js.stripe.com https://hooks.stripe.com https://checkout.stripe.com",
      "media-src 'self' blob:",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "upgrade-insecure-requests",
    ].join("; "),
  );
  if (requestUrl.protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  }
  if (
    PRIVATE_ROUTE_PREFIXES.some(
      (prefix) => requestUrl.pathname === prefix || requestUrl.pathname.startsWith(`${prefix}/`),
    )
  ) {
    headers.set("Cache-Control", "private, no-store, no-cache, max-age=0, must-revalidate");
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (requestUrl.hostname === "app.haccora.co.uk" || isTrainingHost(requestUrl.hostname)) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  if (isTrainingHost(requestUrl.hostname)) {
    headers.set("Cache-Control", "private, no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function canonicalHostRedirect(request: Request): Response | undefined {
  if (request.method !== "GET" && request.method !== "HEAD") return undefined;

  const requestUrl = new URL(request.url);
  if (requestUrl.hostname === "www.haccora.co.uk") {
    requestUrl.hostname = "haccora.co.uk";
    return Response.redirect(requestUrl, 308);
  }
  if (
    (requestUrl.hostname === "app.haccora.co.uk" || isTrainingHost(requestUrl.hostname)) &&
    requestUrl.pathname === "/"
  ) {
    requestUrl.pathname = "/login";
    return Response.redirect(requestUrl, 302);
  }
  return undefined;
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);
      if (isTrainingHost(url.hostname) && url.protocol === "https:") {
        if (url.pathname === "/api/training-sandbox") {
          return withSecurityHeaders(await handleTrainingSandbox(request), request);
        }
        if (request.method === "GET" || request.method === "HEAD") {
          const assets: Record<string, [string, string]> = {
            "/training-sandbox.css": [trainingCss, "text/css; charset=utf-8"],
            "/training-sandbox.js": [trainingScript, "text/javascript; charset=utf-8"],
          };
          const asset = assets[url.pathname];
          if (asset) {
            return withSecurityHeaders(
              new Response(request.method === "HEAD" ? null : asset[0], {
                headers: { "Content-Type": asset[1] },
              }),
              request,
            );
          }
          if (url.pathname === "/" || url.pathname === "/login" || url.pathname === "/training") {
            return withSecurityHeaders(
              new Response(request.method === "HEAD" ? null : trainingPage, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
              }),
              request,
            );
          }
        }
        return withSecurityHeaders(new Response("Not available in training mode", { status: 404 }), request);
      }
      if (isTrainingHost(url.hostname)) {
        if (!trainingServerRequestAllowed(request.method, url.pathname)) {
          return withSecurityHeaders(
            new Response("Unavailable in training mode", { status: 403 }),
            request,
          );
        }
        if (!getPublicSupabaseConfig(url.hostname).configured) {
          return withSecurityHeaders(
            new Response("Haccora training is awaiting its isolated backend configuration.", {
              status: 503,
              headers: { "content-type": "text/plain; charset=utf-8" },
            }),
            request,
          );
        }
      }
      const hostRedirect = canonicalHostRedirect(request);
      if (hostRedirect) return withSecurityHeaders(hostRedirect, request);

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response), request);
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        request,
      );
    }
  },
};
