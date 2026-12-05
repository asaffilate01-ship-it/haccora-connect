import { readdirSync } from "node:fs";
import path from "node:path";

function filesUnder(root, prefix) {
  const files = [];
  for (const entry of readdirSync(path.join(root, prefix), { withFileTypes: true })) {
    const relative = prefix + "/" + entry.name;
    if (entry.isDirectory()) files.push(...filesUnder(root, relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}

export function productionWorkflowInventory(root) {
  const entries = [];
  const add = (id, mode) => entries.push({ id, mode });
  for (const file of filesUnder(root, "src/routes")) {
    if (/^src\/routes\/(app\.|platform[.-]).*\.tsx$/.test(file)) {
      add("web:" + file, "production-web");
    }
  }
  for (const file of filesUnder(root, "mobile/app")) {
    if (file.endsWith(".tsx") && !file.endsWith("/_layout.tsx")) {
      add("ios:" + file, "production-ios");
      add("android:" + file, "production-android");
    }
  }
  for (const file of filesUnder(root, "supabase/functions")) {
    if (/^supabase\/functions\/[^/]+\/index\.ts$/.test(file)) {
      add("edge:" + file, "production-api");
    }
  }
  for (const workflow of [
    "private-code-demo-and-all-business-role-lessons",
    "franchise-invitation-capacity-delegation-and-revocation",
    "tenant-and-premises-cross-scope-negative-tests",
    "goods-in-batch-stock-recall",
    "temperature-alert-to-corrective-action",
    "recipe-allergen-change-and-ppds-label",
    "inspection-evidence-export-and-media-access",
    "training-progress-and-manager-signoff",
    "pwa-install-offline-and-reconnect",
    "pricing-enquiry-to-sales-record",
  ]) {
    add("journey:" + workflow, "production-web");
  }
  for (const platform of ["ios", "android"]) {
    for (const workflow of [
      "account-and-premises-switch",
      "camera-qr-photo-video-and-permissions",
      "offline-restart-reconnect-idempotency",
      "biometric-lock-and-password-recovery",
      "physical-label-printer-and-probe",
    ]) {
      add(platform + ":" + workflow, "production-" + platform);
    }
  }
  for (const workflow of [
    "stripe-checkout-renewal-cancellation-dunning-and-replay",
    "franchise-location-add-on-billing",
    "transactional-email-delivery",
    "sms-delivery",
    "apns-physical-device-delivery",
    "fcm-physical-device-delivery",
    "web-push-delivery",
    "sensor-ingestion-and-alert",
    "scheduled-dispatch-and-retry",
    "private-storage-and-malware-scan",
    "signed-webhook-delivery-and-retry",
    "ai-provider-source-linked-draft-and-human-approval",
    "dokuvera-omniqora-and-veyumo",
  ]) {
    add("provider:" + workflow, "production-provider");
  }
  return entries.sort((a, b) => a.id.localeCompare(b.id, "en"));
}
