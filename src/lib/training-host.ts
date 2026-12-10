/** Exact host and independent project checks for the public training deployment. */
export const TRAINING_HOST = "demo.haccora.co.uk";
export const TRAINING_ORIGIN = "https://" + TRAINING_HOST;
export const TRAINING_CANONICAL_ORIGIN = "https://haccora.co.uk";
export const TRAINING_ENTRY = TRAINING_CANONICAL_ORIGIN + "/training";

export function isTrainingSandboxOrigin(origin: string): boolean {
  return origin === TRAINING_CANONICAL_ORIGIN;
}

export function isTrainingSandboxPath(pathname: string): boolean {
  return [
    "/practice",
    "/practice/",
    "/training-sandbox.css",
    "/training-sandbox.js",
    "/training-qr-decoder.js",
    "/api/training-sandbox",
  ].includes(pathname);
}

export function isSameProjectDemoEntry(pathname: string): boolean {
  return ["/training", "/training/", "/demo", "/demo/"].includes(pathname);
}

export function isFullTrainingEntry(pathname: string): boolean {
  return isSameProjectDemoEntry(pathname) || ["/full-demo", "/full-demo/"].includes(pathname);
}

export type TrainingPublicSettings = {
  enabled?: string | null;
  url?: string | null;
  publishableKey?: string | null;
  productionRef?: string | null;
  emailDomain?: string | null;
  custom?: string | null;
};

export function isTrainingHost(hostname: unknown): boolean {
  return hostname === TRAINING_HOST;
}

export function supabaseProjectRef(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(value)?.[1] ?? null;
}

/** A public key only, explicitly different from every configured production origin. */
export function trainingConnection(
  settings: TrainingPublicSettings,
  productionUrls: readonly unknown[],
) {
  const ref = supabaseProjectRef(settings.url);
  const productionRef = settings.productionRef;
  const knownProduction = productionUrls.filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  if (
    settings.enabled !== "true" ||
    !ref ||
    !productionRef ||
    !/^[a-z0-9]{20}$/.test(productionRef) ||
    ref === productionRef ||
    !knownProduction.length ||
    knownProduction.some((url) => supabaseProjectRef(url) !== productionRef) ||
    typeof settings.publishableKey !== "string" ||
    !/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(settings.publishableKey) ||
    typeof settings.emailDomain !== "string" ||
    !/^[a-z0-9.-]+\.test$/.test(settings.emailDomain)
  ) {
    return { url: null, publishableKey: null, configured: false };
  }
  return {
    url: `https://${ref}.supabase.co`,
    publishableKey: settings.publishableKey,
    configured: true,
  };
}

/** Demo requests must never reach real payment, integration or server-function handlers. */
export function trainingServerRequestAllowed(method: string, pathname: string): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  if (pathname.includes("%") || pathname.includes("\\")) return false;
  return (
    ["/", "/login", "/onboarding", "/account-status", "/health.json"].includes(pathname) ||
    /^\/(?:app|platform|platform-prospects|platform-support|legal)(?:\/|$)/.test(pathname) ||
    /^\/(?:assets|_build|icons|brand|media|images|downloads)\//.test(pathname) ||
    ["/sw.js", "/manifest.webmanifest", "/favicon.ico", "/favicon.png"].includes(pathname)
  );
}
