import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/kitchen-routines.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { routineSteps, routineTitle, routineKey, validateRoutineReviews } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("routine reviews have stable, distinct site and day identities", () => {
  assert.equal(new Set(routineSteps.map(routineTitle)).size, routineSteps.length);
  const step = routineSteps[0];
  assert.notEqual(
    routineKey("site-a", "2026-12-02", step),
    routineKey("site-b", "2026-12-02", step),
  );
  assert.notEqual(
    routineKey("site-a", "2026-12-02", step),
    routineKey("site-a", "2026-12-03", step),
  );
  assert.deepEqual(
    [...new Set(routineSteps.map((step) => step.phase))],
    ["open", "service", "close"],
  );
});

test("daily reviews require scoped persisted evidence, not optimistic check toggles", async () => {
  const page = await read("src/routes/app.routines.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /result.count !== result.data.length/);
  assert.match(page, /idempotency_key: routineKey\(locationId, day, selected\)/);
  assert.match(page, /note.trim\(\).length < 12/);
  assert.match(page, /if \(error \|\| !data\?\.id\)/);
  assert.doesNotMatch(page, /status: "voided"/);
});

test("food readings include actual subject and approved limits", async () => {
  const page = await read("src/routes/app.temperature.tsx");
  for (const kind of ["Cooking core", "Reheating", "Cooling", "Food delivery"]) {
    assert.ok(page.includes(kind));
  }
  assert.match(page, /location_id: locationId/);
  assert.match(page, /organization_id: organizationId/);
  assert.match(page, /target_min: lower/);
  assert.match(page, /target_max: upper/);
  assert.match(page, /if \(error \|\| !data\?\.id\)/);
  assert.doesNotMatch(page, /parseFloat/);
});

test("routine evidence rejects mixed premises, dates, duplicated steps and incomplete reads", () => {
  const scope = {
    organizationId: "org-a",
    locationId: "site-a",
    day: "2026-10-25",
    start: "2026-10-24T23:00:00.000Z",
    end: "2026-10-26T00:00:00.000Z",
  };
  const step = routineSteps[0];
  const row = {
    id: "review-a",
    title: routineTitle(step),
    note: "Reviewed recorded refrigeration evidence.",
    completed_at: "2026-10-25T23:30:00.000Z",
    organization_id: scope.organizationId,
    location_id: scope.locationId,
    kind: "routine",
    status: "completed",
    idempotency_key: routineKey(scope.locationId, scope.day, step),
    user_id: "actor-a",
  };
  assert.deepEqual(validateRoutineReviews([row], 1, scope), [row]);
  assert.deepEqual(validateRoutineReviews([], 0, scope), []);
  assert.throws(() => validateRoutineReviews([row], 2, scope));
  assert.throws(() => validateRoutineReviews([row, { ...row, id: "another" }], 2, scope));
  for (const change of [
    { organization_id: "org-b" },
    { location_id: "site-b" },
    { completed_at: scope.end },
    { completed_at: "invalid" },
    { note: "short" },
    { idempotency_key: "legacy" },
    { status: "voided" },
  ]) {
    assert.throws(() => validateRoutineReviews([{ ...row, ...change }], 1, scope));
  }
});

test("diary routine panel is read-only and does not infer a safety pass or historical snapshot", async () => {
  const page = await read("src/components/DiaryRoutineEvidence.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /validateRoutineReviews\(result.data, result.count/);
  assert.match(page, /reviews currently recorded for this date/);
  assert.match(page, /No review recorded/);
  assert.doesNotMatch(page, /\.(insert|update|upsert|delete)\(/);
  const diary = await read("src/routes/app.diary.tsx");
  assert.match(diary, /canAccess\(user.role, "routines", user.inspectorScopes\)/);
});
