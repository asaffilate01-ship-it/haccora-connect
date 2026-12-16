import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/stock-write-capability.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { confirmStockWriteCapability } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const scope = { organizationId: "org-a", locationId: "site-a" };
const ok = () => Promise.resolve({ data: true, error: null });
const ledger =
  (rows = []) =>
  () =>
    Promise.resolve({ data: rows, error: null });
const marker = {
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  balance_before: null,
  balance_after: null,
  unit_snapshot: null,
};

test("stock writes remain unavailable without a positive scoped permission response", async () => {
  for (const data of [false, null, "true", 1, {}, undefined]) {
    assert.equal(
      await confirmStockWriteCapability(
        scope,
        () => Promise.resolve({ data, error: null }),
        () => assert.fail("ledger must not be queried"),
      ),
      false,
    );
  }
  assert.equal(
    await confirmStockWriteCapability(scope, () => Promise.reject(new Error("offline")), ledger()),
    false,
  );
  assert.equal(
    await confirmStockWriteCapability(
      scope,
      () => Promise.resolve({ data: true, error: { code: "missing-function" } }),
      ledger(),
    ),
    false,
  );
});

test("legacy, malformed and cross-site ledger responses do not authorise writes", async () => {
  for (const data of [
    null,
    {},
    [{ organization_id: scope.organizationId, location_id: scope.locationId }],
    [{ ...marker, location_id: "site-b" }],
    [{ ...marker, organization_id: "org-b" }],
    [marker, marker],
  ]) {
    assert.equal(await confirmStockWriteCapability(scope, ok, ledger(data)), false);
  }
  assert.equal(
    await confirmStockWriteCapability(scope, ok, () =>
      Promise.resolve({ data: [], error: { code: "missing-column" } }),
    ),
    false,
  );
  assert.equal(await confirmStockWriteCapability(scope, ok, ledger()), true);
  assert.equal(await confirmStockWriteCapability(scope, ok, ledger([marker])), true);
  assert.equal(
    await confirmStockWriteCapability({ ...scope, locationId: "" }, ok, ledger()),
    false,
  );
});

test("every web stock mutation rechecks both managed schema markers before writing", () => {
  const route = read("../src/routes/app.stock.tsx");
  assert.match(route, /supabase\.rpc\("stock_site_access"/);
  assert.match(route, /p_organization: organizationId/);
  assert.match(route, /p_location: locationId/);
  assert.match(route, /p_write: true/);
  assert.match(route, /balance_before,balance_after,unit_snapshot/);
  assert.match(route, /setWriteReady\(false\)/);
  for (const name of ["saveItem", "saveTarget", "saveCount"]) {
    const start = route.indexOf("const " + name + " = async () => {");
    assert.ok(start >= 0);
    const body = route.slice(start, route.indexOf("\n  };", start));
    assert.match(body, /!writeReady/);
    const guard = body.indexOf("if (!(await requireWrite())) return;");
    const write = body.search(/\.(insert|update)\(/);
    assert.ok(guard >= 0 && write > guard, name);
  }
  assert.match(route, /Read-only review remains available/);
});
