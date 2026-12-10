export type TrainingCodeKind = "practice" | "demo";

export type PreparedTrainingCode = {
  kind: TrainingCodeKind;
  code: string;
  sql: string | null;
};

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Local preparation only: no network, storage, logging or authority to activate access. */
export async function prepareTrainingCode(
  kind: TrainingCodeKind,
  provider: Crypto = globalThis.crypto,
): Promise<PreparedTrainingCode> {
  if (kind !== "practice" && kind !== "demo") throw Error("Unknown training code kind");
  const code = hex(provider.getRandomValues(new Uint8Array(32)));
  if (kind === "demo") return { kind, code, sql: null };
  const digest = hex(
    new Uint8Array(await provider.subtle.digest("SHA-256", new TextEncoder().encode(code))),
  );
  const sql = [
    "UPDATE public.training_sandbox_settings",
    "SET code_digest = '" + digest + "', generation = gen_random_uuid()",
    "WHERE singleton = true AND enabled = true",
    "  AND NOT EXISTS (",
    "    SELECT 1 FROM public.training_sandbox_sessions WHERE expires_at > now()",
    "  )",
    "RETURNING singleton;",
  ].join("\n");
  return { kind, code, sql };
}
