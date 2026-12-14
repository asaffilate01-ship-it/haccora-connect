import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  assetExpiryLabel,
  assetQuantity,
  checkReading,
  coldStorage,
  decodeAssetWorkspace,
} from "../src/lib/asset-workspace.ts";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const assetId = "aa100000-0000-4000-8000-000000000001";
const linkId = "aa200000-0000-4000-8000-000000000001";
const fixture = () => ({
  assetId,
  day: "2026-12-14",
  canManage: true,
  canRecord: true,
  links: [
    {
      id: linkId,
      kind: "contents",
      name: "Milk",
      unit: "litres",
      quantity: 4,
      expires_on: "2026-12-15",
      batch: "LOT-1",
      instruction: null,
      active: true,
    },
  ],
  choices: [],
  checks: [],
});

test("asset evidence is scoped, complete, and distinguishes recorded lots from targets", () => {
  assert.deepEqual(decodeAssetWorkspace(fixture(), assetId), fixture());
  assert.throws(() => decodeAssetWorkspace(fixture(), linkId));
  const bad = fixture();
  bad.links.push(bad.links[0]);
  assert.throws(() => decodeAssetWorkspace(bad, assetId));
  assert.throws(() => decodeAssetWorkspace({ ...fixture(), day: "2026-02-30" }, assetId));
  assert.throws(() => decodeAssetWorkspace({ ...fixture(), links: null }, assetId));
  const missing = fixture();
  missing.links[0].quantity = null;
  assert.equal(decodeAssetWorkspace(missing, assetId).links[0].quantity, null);
  missing.links[0].kind = "expected";
  assert.throws(() => decodeAssetWorkspace(missing, assetId));
});

test("quantity and temperature require actual finite input, expiry is not inferred", () => {
  assert.equal(assetQuantity(""), null);
  assert.equal(assetQuantity("-1"), null);
  assert.equal(assetQuantity("2.5"), 2.5);
  assert.equal(checkReading(""), null);
  assert.equal(checkReading("NaN"), null);
  assert.equal(checkReading("-18.5"), -18.5);
  assert.equal(coldStorage("freezer"), true);
  assert.equal(coldStorage("shelf"), false);
  assert.equal(assetExpiryLabel(null, "2026-12-14"), "Expiry not recorded");
  assert.equal(
    assetExpiryLabel("2026-12-13", "2026-12-14"),
    "Past recorded expiry — review",
  );
});

test("web and native use the same decoder and mount the real asset workspace", async () => {
  assert.equal(await read("src/lib/asset-workspace.ts"), await read("mobile/lib/asset-workspace.ts"));
  const web = await read("src/routes/app.assets.$assetId.tsx");
  const native = await read("mobile/app/assets/[assetId].tsx");
  assert.match(web, /<AssetWorkspacePanel/);
  assert.match(native, /<AssetWorkspacePanel/);
  assert.match(web, /asset.location_id === user.locationId/);
  assert.match(native, /asset.location_id === locationId/);
  const register = await read("mobile/app/assets/index.tsx");
  assert.match(register, /assets.manage/);
  assert.match(register, /Save and open asset/);
  assert.match(register, /result.data.organization_id !== organizationId/);
});

test("asset candidate reuses source rows and validates camera-linked checks in isolated CI", async () => {
  const sql = await read("scripts/managed-repairs/asset-workspace-review.sql");
  assert.match(sql, /security invoker/);
  assert.match(sql, /unique\(expiry_item_id\)/);
  assert.match(sql, /unique\(cleaning_task_id\)/);
  assert.match(sql, /s.source in \('web_camera','native_camera'\)/);
  assert.match(sql, /s.scanner_user_id=auth.uid\(\)/);
  assert.match(sql, /scan_id uuid not null unique/);
  assert.match(sql, /actual temperature reading required/);
  assert.doesNotMatch(sql, /update\s+public\.stock_items/i);
  assert.doesNotMatch(sql, /security definer/i);
  const workflow = await read(".github/workflows/asset-workspace-review.yml");
  assert.match(workflow, /docker exec -i "\$HACCORA_CI_DB_CONTAINER"/);
  assert.match(workflow, /supabase test db/);
  assert.doesNotMatch(workflow, /--linked|--db-url|supabase link/);
});
