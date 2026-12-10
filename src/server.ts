import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { RELEASE_SHA, RELEASE_VERIFIED } from "./lib/release";
import {
  isTrainingHost,
  isTrainingSandboxOrigin,
  isTrainingSandboxPath,
  isFullTrainingEntry,
  isSameProjectDemoEntry,
  trainingServerRequestAllowed,
  TRAINING_CANONICAL_ORIGIN,
  TRAINING_ORIGIN,
  TRAINING_HOST,
} from "./lib/training-host";
import { getPublicSupabaseConfig } from "./integrations/supabase/config";
import { handleTrainingSandbox } from "./lib/training-sandbox.server";
import trainingPage from "./lib/training-sandbox.html?raw";
import trainingCss from "./lib/training-sandbox.css?raw";
import trainingScript from "./lib/training-sandbox.js?raw";
import trainingQrDecoder from "@zxing/browser/umd/zxing-browser.min.js?raw";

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

function withSecurityHeaders(response: Response, request: Request, demoBackend?: string): Response {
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
  if (
    isTrainingHost(requestUrl.hostname) ||
    isTrainingSandboxPath(requestUrl.pathname) ||
    isFullTrainingEntry(requestUrl.pathname)
  ) {
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("Referrer-Policy", "no-referrer");
    const sandboxPolicy =
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; " +
      "img-src 'self' data: blob:; media-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'";
    const demoPolicy = demoBackend
      ? [
          "default-src 'self'",
          "base-uri 'self'",
          "frame-ancestors 'none'",
          "form-action 'self'",
          "object-src 'none'",
          "script-src 'self' 'unsafe-inline'",
          "script-src-attr 'none'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: " + demoBackend,
          "font-src 'self' data:",
          "connect-src 'self' " + demoBackend + " " + demoBackend.replace("https:", "wss:"),
          "frame-src 'none'",
          "media-src 'self' blob: " + demoBackend,
          "worker-src 'self' blob:",
          "manifest-src 'self'",
        ].join("; ")
      : sandboxPolicy;
    headers.set("Content-Security-Policy", demoPolicy);
    headers.set(
      "Permissions-Policy",
      "camera=(self), geolocation=(self), microphone=(), payment=()",
    );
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
      // The canonical site offers a labelled simulation if the full application is disabled.
      // The explicit full-demo entry and dedicated host still require an independent backend.
      const demoEntry = isFullTrainingEntry(url.pathname);
      const demoHost = isTrainingHost(url.hostname);
      let demoBackend: string | undefined;
      if (demoEntry || demoHost) {
        const allowedOrigin =
          url.origin === TRAINING_CANONICAL_ORIGIN || url.origin === TRAINING_ORIGIN;
        if (!allowedOrigin || (request.method !== "GET" && request.method !== "HEAD")) {
          return withSecurityHeaders(
            new Response("Demo request rejected", { status: 403 }),
            request,
          );
        }
        const config = getPublicSupabaseConfig(TRAINING_HOST);
        const activated = process.env.HACCORA_FULL_DEMO_ENABLED === "true";
        if (!activated || !config.configured || !config.url) {
          if (url.origin === TRAINING_CANONICAL_ORIGIN && isSameProjectDemoEntry(url.pathname)) {
            return withSecurityHeaders(
              new Response(request.method === "HEAD" ? null : trainingPage, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
              }),
              request,
            );
          }
          return withSecurityHeaders(
            new Response(
              request.method === "HEAD"
                ? null
                : '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Haccora training availability</title></head><body><main><h1>Full application demo unavailable</h1><p>The full application demo is not activated. Contact Haccora support.</p><p>The isolated training environment is not ready. No customer account is required to practise selected workflows.</p><p><a href="https://haccora.co.uk/practice">Open the practice sandbox</a> (selected exercises, not the full application).</p><p><a href="https://haccora.co.uk/contact?access=demo">Request private demo access</a>. Our team reviews requests; no access is granted automatically. <a href="https://demo.haccora.co.uk/login">Retry the full demo</a> if you already have approved access.</p></main></body></html>',
              {
                status: 503,
                headers: {
                  "Content-Type": "text/html; charset=utf-8",
                  "Cache-Control": "no-store",
                },
              },
            ),
            request,
          );
        }
        if (demoEntry || url.pathname === "/") {
          return withSecurityHeaders(Response.redirect(TRAINING_ORIGIN + "/login", 302), request);
        }
        if (!trainingServerRequestAllowed(request.method, url.pathname)) {
          return withSecurityHeaders(
            new Response("Not available in the demo", { status: 404 }),
            request,
          );
        }
        demoBackend = config.url;
      }
      if (isTrainingSandboxPath(url.pathname)) {
        if (!isTrainingSandboxOrigin(url.origin)) {
          return withSecurityHeaders(new Response("HTTPS required", { status: 403 }), request);
        }
        if (url.pathname === "/api/training-sandbox") {
          return withSecurityHeaders(await handleTrainingSandbox(request), request);
        }
        if (request.method === "GET" || request.method === "HEAD") {
          const assets: Record<string, [string, string]> = {
            "/training-sandbox.css": [trainingCss, "text/css; charset=utf-8"],
            "/training-sandbox.js": [trainingScript, "text/javascript; charset=utf-8"],
            "/training-qr-decoder.js": [trainingQrDecoder, "text/javascript; charset=utf-8"],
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
          if (url.pathname === "/practice" || url.pathname === "/practice/") {
            return withSecurityHeaders(
              new Response(request.method === "HEAD" ? null : trainingPage, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
              }),
              request,
            );
          }
        }
        return withSecurityHeaders(
          new Response("Not available in training mode", { status: 404 }),
          request,
        );
      }
      const hostRedirect = canonicalHostRedirect(request);
      if (hostRedirect) return withSecurityHeaders(hostRedirect, request);

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(
        await normalizeCatastrophicSsrResponse(response),
        request,
        demoBackend,
      );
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
