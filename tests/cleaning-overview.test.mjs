import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/cleaning-evidence.ts", import.meta.url), "utf8");
const native = await readFile(
  new URL("../mobile/lib/cleaning-evidence.ts", import.meta.url),
  "utf8",
);
assert.equal(native, source);
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  cleaningEvidenceOverview,
  cleaningEvidenceStatus,
  cleaningMethodsForReview,
  cleaningReviewLabel,
  latestCleaningCompletions,
  matchesCleaningReview,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const completion = (task, result, notes = null, hour = "09") => ({
  id: `${task}-${hour}`,
  task_id: task,
  completed_at: `2026-12-03T${hour}:00:00Z`,
  result,
  notes,
  idempotency_key: null,
});
const methods = (...ids) => ids.map((id) => ({ id }));

test("overview counts only active methods with the latest selected-day result", () => {
  const latest = latestCleaningCompletions([
    completion("prep", "satisfactory"),
    completion("prep", "issue_reported", "Surface still dirty", "10"),
    completion("oven", "recleaned", "Repeated full cleaning"),
    completion("sink", "satisfactory"),
    completion("archived", "satisfactory"),
  ]);
  const overview = cleaningEvidenceOverview(methods("prep", "oven", "sink", "floor"), latest);
  assert.equal(overview.total, 4);
  assert.equal(overview.needsReview, 1);
  assert.deepEqual(overview.counts, {
    satisfactory: 1,
    recleaned: 1,
    issue_reported: 1,
    missing: 1,
    review: 0,
    pending: 0,
  });
  assert.equal(overview.statuses.get("prep"), "issue_reported");
  assert.equal(overview.statuses.has("archived"), false);
});

test("queued results override displayed status without counting as confirmed", () => {
  const latest = latestCleaningCompletions([completion("prep", "satisfactory")]);
  const review = cleaningEvidenceOverview(
    methods("prep", "sink", "floor"),
    latest,
    new Set(["prep", "floor", "other-site"]),
  );
  assert.equal(review.counts.pending, 2);
  assert.equal(review.needsReview, 2);
  assert.equal(review.counts.satisfactory, 0);
  assert.equal(review.counts.missing, 1);
  assert.equal(review.total, 3);
});

test("unknown outcomes and incomplete exception notes require review", () => {
  assert.equal(cleaningEvidenceStatus(completion("a", "unknown")), "review");
  assert.equal(cleaningEvidenceStatus(completion("a", "recleaned", "short")), "review");
  assert.equal(cleaningEvidenceStatus(completion("a", "issue_reported")), "review");
  assert.equal(cleaningEvidenceStatus(completion("a", "satisfactory", "x".repeat(2001))), "review");
  assert.equal(cleaningEvidenceStatus(undefined), "missing");
  assert.equal(cleaningEvidenceStatus(undefined, true), "pending");
});

test("review filters preserve the distinction between missing, pending and positive evidence", () => {
  for (const status of ["issue_reported", "review", "pending"]) {
    assert.equal(matchesCleaningReview(status, "attention"), true);
    assert.equal(matchesCleaningReview(status, "recorded"), false);
  }
  assert.equal(matchesCleaningReview("missing", "missing"), true);
  assert.equal(matchesCleaningReview("missing", "attention"), false);
  assert.equal(matchesCleaningReview("satisfactory", "recorded"), true);
  assert.equal(matchesCleaningReview("recleaned", "recorded"), true);
  assert.equal(cleaningReviewLabel("pending"), "Queued — server confirmation pending");
  assert.equal(cleaningReviewLabel("review"), "Result needs review");
});

test("empty and invalid active method lists do not invent successful evidence", () => {
  const latest = new Map();
  assert.equal(cleaningEvidenceOverview([], latest).total, 0);
  assert.throws(() => cleaningEvidenceOverview(methods("a", "a"), latest));
  assert.throws(() => cleaningEvidenceOverview(methods(" "), latest));
});

test("task-first order puts current exceptions and pending evidence before positive results", () => {
  const tasks = ["clean", "pending", "missing", "issue", "review", "recleaned"].map((id) => ({
    id,
    area: id,
    instruction: "Clean prep surface",
    chemical: "Approved detergent",
    frequency: "each_shift",
  }));
  const statuses = new Map([
    ["clean", "satisfactory"],
    ["pending", "pending"],
    ["missing", "missing"],
    ["issue", "issue_reported"],
    ["review", "review"],
    ["recleaned", "recleaned"],
  ]);
  const select = (filter, query = "") =>
    cleaningMethodsForReview(tasks, statuses, filter, query).map((row) => row.id);
  assert.deepEqual(select("all"), ["issue", "review", "pending", "missing", "recleaned", "clean"]);
  assert.deepEqual(select("attention"), ["issue", "review", "pending"]);
  assert.deepEqual(select("missing"), ["missing"]);
  assert.deepEqual(select("attention", "  detergent EACH shift "), ["issue", "review", "pending"]);
  assert.deepEqual(select("all", "no match"), []);
  assert.equal(tasks[0].id, "clean");
  statuses.delete("clean");
  assert.equal(select("all").includes("clean"), false);
});

test("web and native provide local task search and preserve review filters", async () => {
  for (const path of ["src/routes/app.cleaning.tsx", "mobile/app/cleaning.tsx"]) {
    const screen = await readFile(new URL("../" + path, import.meta.url), "utf8");
    assert.match(screen, /cleaningMethodsForReview\(tasks, overview.statuses, filter, search\)/);
    assert.match(screen, /Find cleaning method/);
    assert.match(screen, /Clear search/);
    assert.match(screen, /cleaningReviewFilters.map/);
  }
});
