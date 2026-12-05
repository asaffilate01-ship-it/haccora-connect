import { readRuntimeSupabaseEnv } from "@/lib/runtime-supabase-env";
import {
  isTrainingHost,
  trainingConnection,
  type TrainingPublicSettings,
} from "@/lib/training-host";

type PublicSupabaseConfig = {
  url: string | null;
  publishableKey: string | null;
  configured: boolean;
};

const nonEmpty = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const publicKey = (value: unknown): string | null => {
  const key = nonEmpty(value);
  return key && !key.startsWith("sb_secret_") ? key : null;
};

/**
 * Resolve the public Supabase connection without touching the client singleton.
 * VITE_* values are embedded for browsers; the aliases support SSR runtimes.
 */
export function getTrainingPublicSettings(): TrainingPublicSettings {
  const runtime = readRuntimeSupabaseEnv().training;
  return {
    enabled: nonEmpty(import.meta.env.VITE_DEMO_TRAINING_ENABLED) ?? runtime?.enabled,
    url: nonEmpty(import.meta.env.VITE_DEMO_SUPABASE_URL) ?? runtime?.url,
    publishableKey:
      nonEmpty(import.meta.env.VITE_DEMO_SUPABASE_PUBLISHABLE_KEY) ?? runtime?.publishableKey,
    productionRef:
      nonEmpty(import.meta.env.VITE_DEMO_PRODUCTION_PROJECT_REF) ?? runtime?.productionRef,
    emailDomain: nonEmpty(import.meta.env.VITE_DEMO_EMAIL_DOMAIN) ?? runtime?.emailDomain,
    custom: nonEmpty(import.meta.env.VITE_DEMO_TRAINING_CUSTOM) ?? runtime?.custom,
  };
}

export function getPublicSupabaseConfig(
  hostname = typeof window !== "undefined" ? window.location.hostname : "",
): PublicSupabaseConfig {
  // These must be direct `import.meta.env.X` references so the bundler
  // inlines the values into the production browser build.
  const buildTimeUrl = import.meta.env.VITE_SUPABASE_URL;
  const buildTimeKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const runtimeEnvironment =
    typeof process !== "undefined" ? (process.env as Record<string, unknown>) : {};
  // Deployments that do not inline VITE_* at build time still receive the
  // connection from the SSR runtime through the injected shell script.
  const injected = readRuntimeSupabaseEnv();

  if (isTrainingHost(hostname)) {
    return trainingConnection(getTrainingPublicSettings(), [
      buildTimeUrl,
      injected.url,
      runtimeEnvironment.SUPABASE_URL,
      runtimeEnvironment.VITE_SUPABASE_URL,
    ]);
  }

  const url =
    nonEmpty(buildTimeUrl) ??
    nonEmpty(injected.url) ??
    nonEmpty(runtimeEnvironment.SUPABASE_URL) ??
    nonEmpty(runtimeEnvironment.VITE_SUPABASE_URL);
  const publishableKey =
    publicKey(buildTimeKey) ??
    publicKey(injected.publishableKey) ??
    publicKey(runtimeEnvironment.SUPABASE_PUBLISHABLE_KEY) ??
    publicKey(runtimeEnvironment.VITE_SUPABASE_PUBLISHABLE_KEY);

  return { url, publishableKey, configured: Boolean(url && publishableKey) };
}

export const isSupabaseConfigured = () => getPublicSupabaseConfig().configured;

export const SUPABASE_UNAVAILABLE_MESSAGE =
  "Haccora authentication is temporarily unavailable because the secure service connection is not configured.";
