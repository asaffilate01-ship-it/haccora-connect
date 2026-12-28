import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("hero product tour is playable, captioned, transcribed and first-party", async () => {
  const [landing, productTour, captions, translations, video, videoStat, posterStat, builder] =
    await Promise.all([
      read("src/routes/index.tsx"),
      read("src/components/marketing/ProductTourDialog.tsx"),
      read("public/media/haccora-product-tour.en.vtt"),
      read("src/lib/i18n.tsx"),
      readFile(new URL("../public/media/haccora-product-tour.mp4", import.meta.url)),
      stat(new URL("../public/media/haccora-product-tour.mp4", import.meta.url)),
      stat(new URL("../public/media/haccora-product-tour-poster.jpg", import.meta.url)),
      read("scripts/build-product-tour.mjs"),
    ]);

  assert.match(landing, /ProductTourDialog/);
  assert.match(productTour, /export function ProductTourDialog/);
  assert.match(productTour, /<button[\s\S]*hero\.video\.title/);
  assert.match(productTour, /<video[\s\S]*controls[\s\S]*playsInline[\s\S]*preload="metadata"/);
  assert.match(productTour, /haccora-product-tour\.en\.vtt/);
  assert.match(productTour, /haccora-product-tour-poster\.jpg/);
  assert.match(productTour, /kind="captions"/);
  assert.match(productTour, /hero\.video\.transcript/);
  assert.doesNotMatch(productTour, /youtube|vimeo/i);
  assert.match(captions, /^WEBVTT/);
  assert.match(captions, /Opening checks, HACCP records, staff tasks/i);
  assert.match(
    translations,
    /Official guidance and your business-specific procedures remain authoritative/i,
  );
  assert.match(translations, /does not guarantee an inspection outcome/i);
  assert.match(builder, /screenshot-temperature\.jpg/);
  assert.match(builder, /mobile-temperature\.jpg/);
  assert.ok(videoStat.size > 750_000, "product tour video is unexpectedly small");
  assert.ok(posterStat.size > 50_000, "product tour poster is unexpectedly small");
  assert.equal(video.subarray(4, 8).toString("ascii"), "ftyp");
});

test("public routes do not depend on a shared site-password gate", async () => {
  const [root, landing, routeTree] = await Promise.all([
    read("src/routes/__root.tsx"),
    read("src/routes/index.tsx"),
    read("src/routeTree.gen.ts"),
  ]);

  assert.doesNotMatch(root, /getGateState|SITE_PASSWORD|to: "\/unlock"/);
  assert.doesNotMatch(landing, /\/unlock|Enter with password|Live site preview/);
  assert.doesNotMatch(routeTree, /\/unlock/);
  assert.match(landing, /<PublicHeader/);
  const shell = await read("src/components/MarketingShell.tsx");
  assert.match(shell, /"\/login"/);
  assert.match(shell, /to=\{destination as never\}/);
});

test("public wording avoids absolute inspection promises and keeps the evidence route public", async () => {
  const [translations, landing, faqs] = await Promise.all([
    read("src/lib/i18n.tsx"),
    read("src/routes/index.tsx"),
    read("src/lib/marketing-faqs.ts"),
  ]);

  assert.doesNotMatch(translations, /Everything the authority asks for/i);
  assert.doesNotMatch(translations, /All evidence is current/i);
  assert.doesNotMatch(translations, /Inspection ready\./i);
  assert.match(translations, /Find and share the evidence your officer needs/i);
  assert.match(translations, /generate a scoped inspection pack/i);
  assert.match(landing, /<Link to="\/help" className="btn-red mt-9">/);
  assert.match(faqs, /retain records for an appropriate period/i);
});

test("help centre covers allergen limits and transparent foreground location evidence", async () => {
  const help = await read("src/lib/help-centre.ts");
  assert.match(help, /Allergens and traceability/);
  assert.match(help, /Privacy, GPS and workforce transparency/);
  assert.match(help, /does not require background location tracking/i);
  assert.match(help, /prepacked for direct sale/i);
  assert.match(help, /does not automatically bypass tenant row-level security/i);
});

test("published Lovable AAL2 replay is narrowly reconciled and public config remains resilient", async () => {
  const [lineage, reconciliation, client] = await Promise.all([
    read("scripts/check-migration-lineage.mjs"),
    read("docs/MIGRATION_RECONCILIATION.md"),
    read("src/integrations/supabase/haccora-client.ts"),
  ]);

  assert.match(
    lineage,
    /require_platform_operator_aal2:20260809212658_86b75e75-ddd4-4ecc-8273-a1a80d42645d\.sql:20260809230000_platform_step_up_security\.sql/,
  );
  assert.match(reconciliation, /Phase 34 platform MFA guard was also applied twice/);
  assert.match(client, /getPublicSupabaseConfig/);
  assert.doesNotMatch(client, /Connect Supabase in Lovable Cloud/);
});
