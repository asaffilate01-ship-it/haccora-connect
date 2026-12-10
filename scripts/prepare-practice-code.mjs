import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

export function preparePracticeRotation() {
  const code = randomBytes(32).toString("hex");
  const digest = createHash("sha256").update(code).digest("hex");
  const sql = [
    "UPDATE public.training_sandbox_settings",
    "SET code_digest = '" + digest + "', generation = gen_random_uuid()",
    "WHERE singleton = true AND enabled = true",
    "  AND NOT EXISTS (",
    "    SELECT 1 FROM public.training_sandbox_sessions WHERE expires_at > now()",
    "  )",
    "RETURNING singleton;",
  ].join("\n");
  return { code, sql };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (
    process.env.CI ||
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    process.argv.length !== 2
  ) {
    console.error("Run only in an owner's private interactive terminal, with no arguments.");
    process.exitCode = 1;
  } else {
    const { code, sql } = preparePracticeRotation();
    console.log("Save this new private cohort code in your password manager: " + code);
    console.log("\nDigest-only SQL for the authorised Haccora UK database editor:\n" + sql);
    console.log("\nNo database change was made. Do not distribute until hosted acceptance passes.");
  }
}
