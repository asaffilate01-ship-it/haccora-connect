import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  countableAssetLinks,
  countObservationLabel,
  decodeAssetObservations,
} from "../src/lib/asset-inventory-observation.ts";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const assetId = "ab100000-0000-4000-8000-000000000001";
const assignmentId = "ab200000-0000-4000-8000-000000000001";
const observationId = "ab300000-0000-4000-8000-000000000001";
const sample = {
  id: observationId,
  assignment_id: assignmentId,
  source_kind: "contents",
  product_name: "Milk",
  unit: "litres",
  reference_qty: 4,
  counted_qty: 3,
  variance: -1,
  recorded_at: "2026-12-14T10:00:00Z",
};

test("physical observations are scoped and preserve reference variance", () => {
  const fixture = { assetId, canRecord: true, observations: [sample] };
  const result = decodeAssetObservations(fixture, assetId);
  assert.equal(result.observations[0].count, 3);
  assert.equal(result.observations[0].reference, 4);
  assert.equal(countObservationLabel(result.observations[0]), "Variance -1 litres — review");
  assert.throws(() => decodeAssetObservations(fixture, observationId));
  for (const observations of [
    [sample, sample],
    [{ ...sample, counted_qty: -1 }],
    [{ ...sample, variance: 0 }],
    [{ ...sample, reference_qty: null, variance: 1 }],
  ]) {
    assert.throws(() => decodeAssetObservations({ ...fixture, observations }, assetId));
  }
  const unknown = { ...sample, reference_qty: null, variance: null };
  const decoded = decodeAssetObservations({ ...fixture, observations: [unknown] }, assetId);
  assert.equal(
    countObservationLabel(decoded.observations[0]),
    "Reference quantity unknown — review",
  );
  assert.deepEqual(
    decodeAssetObservations({ ...fixture, observations: [] }, assetId).observations,
    [],
  );
});

test("active batches sort by recorded expiry before targets without aggregating quantities", () => {
  const link = {
    id: assignmentId,
    name: "Milk",
    unit: "litres",
    quantity: 4,
    kind: "contents",
    expires_on: "2026-12-15",
    active: true,
    batch: "LOT-A",
    instruction: null,
  };
  const rows = [
    { ...link, id: "target", kind: "expected", expires_on: null },
    { ...link, id: "later", expires_on: "2026-12-16" },
    { ...link, id: "inactive", active: false },
    { ...link, id: "missing-unit", unit: null },
    link,
    { ...link, id: "method", kind: "cleaning" },
  ];
  assert.deepEqual(
    countableAssetLinks(rows, "milk").map((row) => row.id),
    [assignmentId, "later", "target"],
  );
  assert.deepEqual(countableAssetLinks(rows, "unknown"), []);
  assert.equal(rows[0].id, "target");
});

test("web and native share count evidence contract and do not change source balances", async () => {
  const web = await read("src/lib/asset-inventory-observation.ts");
  const native = await read("mobile/lib/asset-inventory-observation.ts");
  assert.equal(web, native);
  for (const path of [
    "src/components/AssetWorkspacePanel.tsx",
    "mobile/components/asset-workspace-panel.tsx",
  ]) {
    assert.match(await read(path), /<AssetInventoryPanel workspace=\{data\}/);
  }
  const sql = await read("scripts/managed-repairs/asset-inventory-observations-review.sql");
  assert.match(sql, /variance numeric generated always/);
  assert.match(sql, /unique\(organization_id,recorded_by,request_id\)/);
  assert.match(sql, /new.recorded_by := auth.uid\(\)/);
  assert.match(sql, /new.recorded_at := clock_timestamp\(\)/);
  assert.doesNotMatch(sql, /update\s+public\.(?:stock_items|expiry_items)/i);
  assert.doesNotMatch(sql, /security definer/i);
});
