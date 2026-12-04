import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/alert-inbox-evidence.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { ALERT_PAGE_SIZE, validAlertCount, verifyAlertPage, verifyAlertAcknowledgements } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { userId: "user-a", organizationId: "company-a", locationId: "site-a" };
const row = {
  id: "alert-a",
  user_id: scope.userId,
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  kind: "food_hygiene_review",
  severity: "warning",
  title: "Qualification review",
  message: null,
  read_at: null,
  created_at: "2026-12-03T09:00:00+00:00",
};
const read = { ...row, read_at: "2026-12-03T09:05:00Z" };

test("web and native use identical evidence rules", () => {
  assert.equal(
    readFileSync(new URL("../src/lib/alert-inbox-evidence.ts", import.meta.url), "utf8"),
    readFileSync(new URL("../mobile/lib/alert-inbox-evidence.ts", import.meta.url), "utf8"),
  );
});

test("site and company-wide personal alerts are projected without scope fields", () => {
  const result = verifyAlertPage(
    [row, { ...row, id: "b", location_id: null }],
    2,
    scope,
    "unread",
    0,
  );
  assert.equal(result.length, 2);
  assert.equal(result[0].id, row.id);
  assert.ok(!Object.hasOwn(result[0], "user_id"));
  assert.ok(!Object.hasOwn(result[0], "organization_id"));
});

test("wrong recipient, company or site invalidates the complete page", () => {
  for (const patch of [
    { user_id: "other" },
    { organization_id: null },
    { organization_id: "other" },
    { location_id: "other" },
    { location_id: undefined },
  ]) {
    assert.throws(() => verifyAlertPage([{ ...row, ...patch }], 1, scope, "all", 0));
    assert.equal(verifyAlertAcknowledgements([{ ...read, ...patch }], [row.id], scope), false);
  }
});

test("page size, count, identity and filter must agree", () => {
  assert.equal(ALERT_PAGE_SIZE, 50);
  const first = Array.from({ length: 50 }, (_, i) => ({ ...row, id: String(i) }));
  assert.equal(verifyAlertPage(first, 51, scope, "all", 0).length, 50);
  assert.equal(verifyAlertPage([row], 51, scope, "all", 1).length, 1);
  assert.throws(() => verifyAlertPage(first.slice(1), 51, scope, "all", 0));
  assert.throws(() => verifyAlertPage([row, row], 2, scope, "all", 0));
  assert.throws(() => verifyAlertPage([read], 1, scope, "unread", 0));
  assert.throws(() => verifyAlertPage([row], 1, scope, "critical", 0));
  assert.equal(
    verifyAlertPage([{ ...row, severity: "critical" }], 1, scope, "critical", 0).length,
    1,
  );
  assert.deepEqual(verifyAlertPage([], 0, scope, "all", 0), []);
  for (const count of [null, -1, 1.5, NaN, "1"]) {
    assert.equal(validAlertCount(count), false);
    assert.throws(() => verifyAlertPage([row], count, scope, "all", 0));
  }
});

test("malformed alert fields cannot be displayed as verified", () => {
  for (const patch of [
    { id: "" },
    { kind: null },
    { severity: " " },
    { title: null },
    { message: {} },
    { created_at: "bad" },
    { read_at: "bad" },
  ]) {
    assert.throws(() => verifyAlertPage([{ ...row, ...patch }], 1, scope, "all", 0));
  }
});

test("acknowledgement requires exactly the requested IDs and recorded timestamps", () => {
  assert.equal(verifyAlertAcknowledgements([read], [row.id], scope), true);
  for (const response of [
    null,
    [],
    [row],
    [{ ...read, id: "other" }],
    [read, read],
    [{ ...read, read_at: "bad" }],
  ]) {
    assert.equal(verifyAlertAcknowledgements(response, [row.id], scope), false);
  }
  assert.equal(verifyAlertAcknowledgements([read, read], [row.id, row.id], scope), false);
  assert.equal(verifyAlertAcknowledgements([read], [], scope), false);
  assert.equal(
    verifyAlertAcknowledgements(
      [read, { ...read, id: "b", location_id: null }],
      ["b", row.id],
      scope,
    ),
    true,
  );
});
