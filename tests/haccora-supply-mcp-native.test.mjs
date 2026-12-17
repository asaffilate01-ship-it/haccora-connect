import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Readable, Writable } from "node:stream";
import {
  createProtocol,
  createReader,
  exactCount,
  ukDayRange,
  verifyContext,
  runStdio,
  UK_PROJECT_ORIGIN,
} from "../scripts/mcp/readonly-tools.mjs";
import {
  confirmSupplierDirectoryRow,
  supplierReviewOrder,
  supplierReviewSummary,
  supplierReviewCsv,
  supplierRequestDraft,
} from "../src/lib/supplier-directory.ts";

const org = "11111111-1111-4111-8111-111111111111";
const loc = "22222222-2222-4222-8222-222222222222";
const actor = "33333333-3333-4333-8333-333333333333";
const base = {
  id: "supplier-a",
  organization_id: org,
  location_id: loc,
  created_by: actor,
  name: "Test supplier",
  category: "Produce",
  contact: "contact private",
  email: "private@example.com",
  phone: "private number",
  status: "pending",
  cert_expires_on: "2026-12-20",
  note: "private note",
};
const today = "2026-12-17",
  horizon = "2027-01-16";
test("supplier review validates scope, prioritises exceptions, avoids exporting contacts or formulas", () => {
  const expired = {
    ...base,
    id: "supplier-b",
    cert_expires_on: "2026-12-01",
    name: " =1+1",
    status: "approved",
  };
  const missing = { ...base, id: "supplier-c", cert_expires_on: null };
  const later = { ...base, id: "supplier-d", cert_expires_on: "2027-09-01" };
  assert.throws(() => confirmSupplierDirectoryRow({ ...base, organization_id: "other" }, org));
  assert.throws(() => confirmSupplierDirectoryRow({ ...base, id: null }, org));
  const source = [later, base, missing, expired];
  assert.deepEqual(
    supplierReviewOrder(source, today, horizon).map((row) => row.id),
    [expired.id, missing.id, base.id, later.id],
  );
  assert.equal(source[0].id, later.id);
  assert.deepEqual(supplierReviewSummary(source, today, horizon), {
    visible: 4,
    pending: 3,
    certificateReview: 3,
  });
  const csv = supplierReviewCsv(source, org, today, horizon);
  assert.ok(csv.includes('"\' =1+1"'));
  assert.doesNotMatch(csv, /private|example.com|contact/i);
  assert.throws(() =>
    supplierReviewCsv([{ ...base, organization_id: "other" }], org, today, horizon),
  );
  const draft = supplierRequestDraft(base);
  assert.match(draft, /Nothing has been sent/);
  assert.doesNotMatch(draft, /private|example.com/);
});
test("native supplier and movement helpers stay in parity with web", async () => {
  for (const name of ["supplier-directory.ts", "stock-movement-review.ts"]) {
    assert.equal(
      await readFile(new URL("../src/lib/" + name, import.meta.url), "utf8"),
      await readFile(new URL("../mobile/lib/" + name, import.meta.url), "utf8"),
    );
  }
  const native = await readFile(new URL("../mobile/app/suppliers.tsx", import.meta.url), "utf8");
  assert.match(native, /\["owner", "manager"\]/);
  assert.match(native, /\.eq\("organization_id", organizationId\)/);
  assert.match(native, /useFocusedEvidence/);
  const movement = await readFile(
    new URL("../mobile/components/StockMovementReview.tsx", import.meta.url),
    "utf8",
  );
  assert.match(movement, /\.eq\("organization_id", organizationId\)/);
  assert.match(movement, /\.eq\("location_id", locationId\)/);
  assert.match(movement, /\.eq\("stock_item_id", itemId\)/);
  assert.match(movement, /verifyMovementPage/);
  assert.doesNotMatch(movement, /\.(insert|update|delete|upsert)\(/);
});
const context = {
  organization_id: org,
  location_id: loc,
  role: "owner",
  membership_status: "active",
  service_status: "active",
};
const token =
  "header." +
  Buffer.from(JSON.stringify({ sub: actor, role: "authenticated" })).toString("base64url") +
  ".signature";
const config = {
  origin: UK_PROJECT_ORIGIN,
  publishableKey: "sb_publishable_test_placeholder",
  accessToken: token,
  now: () => new Date("2026-12-17T11:30:00Z"),
};
const rpc = (id, method, params) => ({ jsonrpc: "2.0", id, method, params });
test("MCP verifies context, exact counts and actual UK daylight-saving boundaries", () => {
  assert.deepEqual(verifyContext(context), { organizationId: org, locationId: loc });
  for (const bad of [
    { ...context, role: "staff" },
    { ...context, role: "inspector" },
    { ...context, service_status: "frozen" },
    { ...context, location_id: null },
  ])
    assert.throws(() => verifyContext(bad));
  assert.equal(exactCount("*/0"), 0);
  assert.equal(exactCount("0-0/25"), 25);
  assert.throws(() => exactCount("0-0/*"));
  assert.deepEqual(ukDayRange(new Date("2026-03-29T12:00:00Z")), {
    day: "2026-03-29",
    start: "2026-03-29T00:00:00.000Z",
    end: "2026-03-29T23:00:00.000Z",
  });
  assert.equal(ukDayRange(new Date("2026-10-25T12:00:00Z")).start, "2026-10-24T23:00:00.000Z");
});
test("read-only MCP scopes every read and prohibits arbitrary provider or service role", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/rpc/get_my_context")) return Response.json(context);
    const parsed = new URL(url);
    assert.equal(options.method, "HEAD");
    assert.equal(parsed.searchParams.get("organization_id"), "eq." + org);
    if (parsed.pathname.endsWith("/locations")) {
      assert.equal(parsed.searchParams.get("id"), "eq." + loc);
      return new Response(null, { headers: { "content-range": "0-0/1" } });
    }
    if (!parsed.pathname.endsWith("/suppliers"))
      assert.equal(parsed.searchParams.get("location_id"), "eq." + loc);
    return new Response(null, { headers: { "content-range": "0-0/2" } });
  };
  const read = createReader({ ...config, fetchImpl });
  const result = await read("premises_check_summary");
  assert.equal(result.completedChecksToday, 2);
  assert.equal(result.premisesId, loc);
  assert.equal(calls.length, 6);
  await assert.rejects(read("custom_table"));
  assert.throws(() => createReader({ ...config, origin: "https://evil.example" }));
  assert.throws(() => createReader({ ...config, publishableKey: "sb_secret_test" }));
  const unauthorized = createReader({
    ...config,
    fetchImpl: async () => Response.json({ ...context, role: "staff" }),
  });
  await assert.rejects(unauthorized("supplier_review_summary"));
});
test("MCP lifecycle, exact allowlist, rejected scope injection, and unavailable outcome", async () => {
  const calls = [];
  const audit = [];
  const handle = createProtocol(
    async (name) => {
      calls.push(name);
      if (name === "supplier_review_summary") throw Error("not ready");
      return { visible: 4 };
    },
    (...args) => audit.push(args),
  );
  assert.equal((await handle(rpc(1, "tools/list"))).error.code, -32002);
  assert.equal(
    (
      await handle(
        rpc(2, "initialize", {
          protocolVersion: "2025-11-25",
          capabilities: {},
          clientInfo: { name: "test", version: "0.1" },
        }),
      )
    ).result.protocolVersion,
    "2025-11-25",
  );
  assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
  assert.equal((await handle(rpc(3, "tools/list"))).result.tools.length, 2);
  assert.equal(
    (
      await handle(
        rpc(4, "tools/call", {
          name: "premises_check_summary",
          arguments: { organizationId: "other" },
        }),
      )
    ).error.code,
    -32602,
  );
  assert.equal(
    (await handle(rpc(5, "tools/call", { name: "delete_stock", arguments: {} }))).error.code,
    -32602,
  );
  assert.deepEqual(
    (await handle(rpc(6, "tools/call", { name: "premises_check_summary", arguments: {} }))).result
      .structuredContent,
    { visible: 4 },
  );
  assert.equal(
    (await handle(rpc(7, "tools/call", { name: "supplier_review_summary" }))).result.isError,
    true,
  );
  assert.deepEqual(calls, ["premises_check_summary", "supplier_review_summary"]);
  assert.equal(audit.length, 2);
});
test("stdio handles split input, notifications and oversized messages", async () => {
  const output = [];
  const sink = new Writable({
    write(chunk, _encoding, done) {
      output.push(String(chunk));
      done();
    },
  });
  const handle = createProtocol(async () => ({}));
  await runStdio({
    input: Readable.from(['{"jsonrpc":"2.0",', '"id":1,"method":"ping"}\nnot-json\n']),
    output: sink,
    handle,
  });
  assert.equal(JSON.parse(output[0]).id, 1);
  assert.equal(JSON.parse(output[1]).error.code, -32700);
  await assert.rejects(
    runStdio({ input: Readable.from(["x".repeat(65537)]), output: sink, handle }),
  );
});

test("premises report withholds unknown totals and CSV labels unavailable evidence", async () => {
  const { validateSite, validateSiteCounts, siteReviewCsv } =
    await import("../src/lib/site-evidence-review.ts");
  const site = validateSite(
    { id: loc, organization_id: org, name: "=Kitchen", is_active: true },
    org,
  );
  assert.throws(() => validateSite({ ...site, organization_id: "other" }, org));
  assert.throws(() => validateSite({ ...site, is_active: false }, org));
  assert.throws(() => validateSiteCounts(site, [null, 0, 0, 0]));
  assert.throws(() => validateSiteCounts(site, [2, 1, 2, 3]));
  const csv = siteReviewCsv(
    [
      { site, evidence: null },
      { site, evidence: validateSiteCounts(site, [1, 2, 3, 1]) },
    ],
    today,
    today,
  );
  assert.match(csv, /"Unavailable"/);
  assert.ok(csv.includes('"\'=Kitchen"'));
  assert.ok(csv.includes('"","","","","Unavailable"'));
});

test("public enquiry topics are restricted to known solutions or partner paths", async () => {
  const { enquiryDetails, enquiryContext } = await import("../src/lib/solution-catalog.ts");
  assert.equal(enquiryContext("unexpected\nprivate"), undefined);
  assert.equal(enquiryContext("__proto__"), undefined);
  assert.equal(enquiryDetails("supplier-partner").type, "partnership");
  assert.equal(enquiryDetails("dishbee-integration").type, "partnership");
  assert.equal(enquiryDetails("digital-haccp").type, "demo");
  assert.equal(enquiryDetails("bad"), null);
});
