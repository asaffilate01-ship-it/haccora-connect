import { mkdir, writeFile } from "node:fs/promises";
import { exerciseAdyenTestPaymentLink } from "../supabase/functions/_shared/adyen-test-platform.ts";

try {
  const result = await exerciseAdyenTestPaymentLink((name) => process.env[name]);
  await mkdir("release-evidence", { recursive: true });
  await writeFile(
    "release-evidence/adyen-test-platform.json",
    JSON.stringify({ ...result, checkedAt: new Date().toISOString() }, null, 2) + "\n",
  );
  console.log("Adyen test platform and hosted link create/read/expire verified.");
} catch {
  console.error(
    "Adyen test acceptance failed. Review protected provider configuration and cleanup.",
  );
  process.exitCode = 1;
}
