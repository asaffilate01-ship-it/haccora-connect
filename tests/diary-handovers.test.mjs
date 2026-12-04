import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const web = read("src/lib/diary-handover.ts");
function load(source, imports = {}) {
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(output.outputText, { exports, Date, require: (name) => imports[name] });
  return exports;
}
const diary = load(read("src/lib/diary-integrity.ts"));
const days = load(read("src/lib/operational-day.ts"));
const client = "@/integrations/supabase/haccora-client";
const imports = { "./diary-integrity": diary, "./operational-day": days };
const { prepareHandovers, matchesHandoverFilter } = load(web, imports);
const base = {
  id: "entry-1",
  organization_id: "org",
  location_id: "site",
  diary_date: "2026-10-25",
  opening_checks: { completed: true },
  closing_checks: {},
  problems: "Chiller alarm",
  corrective_actions: "Engineer attended",
  signed_off_at: null,
  signed_off_by: null,
};
const prepare = (rows, count) =>
  prepareHandovers(rows, count, "org", "site", "2026-10-01", "2026-10-30");

test("web and native use identical handover data rules", () => {
  assert.equal(read("mobile/lib/diary-handover.ts").replace("@/lib/supabase", client), web);
});

test("handover filters preserve problems on signed entries and distinguish incomplete signatures", () => {
  const rows = [
    { ...base, signed_off_by: "manager", signed_off_at: "2026-10-25T12:00:00Z" },
    { ...base, id: "2", diary_date: "2026-10-29", problems: "  " },
    { ...base, id: "3", diary_date: "2026-10-27", signed_off_by: "manager" },
    { ...base, id: "4", diary_date: "2026-10-26", signed_off_at: "2026-10-26T12:00:00Z" },
  ];
  const { entries } = prepare(rows, 4);
  assert.deepEqual(
    Array.from(entries, (row) => row.signature),
    ["Awaiting sign-off", "Incomplete signature", "Incomplete signature", "Signed off"],
  );
  assert.equal(entries.filter((row) => matchesHandoverFilter(row, "Sign-off review")).length, 3);
  assert.equal(entries.filter((row) => matchesHandoverFilter(row, "Reported problems")).length, 3);
  const signed = entries[3];
  assert.equal(matchesHandoverFilter(signed, "Reported problems"), true);
  assert.equal(signed.opening, true);
  assert.equal(signed.closing, false);
  assert.equal(signed.actions, base.corrective_actions);
});

test("incomplete, out-of-window, duplicate and wrong-premises history is unavailable", () => {
  for (const [rows, count] of [
    [null, 0],
    [[], null],
    [[], 1],
    [[base], 2],
    [[base, { ...base, id: "2" }], 2],
    [[base, { ...base, diary_date: "2026-10-20" }], 2],
    ...[
      { location_id: "foreign" },
      { organization_id: "other" },
      { diary_date: "2026-09-30" },
      { diary_date: "2026-10-31" },
      { diary_date: "2026-09-31" },
      { corrective_actions: null },
    ].map((patch) => [[{ ...base, ...patch }], 1]),
  ])
    assert.throws(() => prepare(rows, count));
  assert.equal(prepare([], 0).entries.length, 0);
});

test("query uses both premises keys and an inclusive 30 UK day window crossing the clock change", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-04-01T23:30:00Z") });
  const calls = [];
  const response = { data: [], count: 0, error: null };
  const builder = {};
  for (const method of ["from", "select", "eq", "gte", "lte", "order", "limit"]) {
    builder[method] = (...args) => {
      calls.push([method, ...args]);
      return method === "limit" ? response : builder;
    };
  }
  const { loadDiaryHandovers } = load(web, { ...imports, [client]: { supabase: builder } });
  const { from, to } = await loadDiaryHandovers("org", "site");
  assert.equal(from, "2026-03-04");
  assert.equal(to, "2026-04-02");
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ["from", "daily_diary_entries"],
    ["select", diary.DIARY_FIELDS + ",organization_id,location_id", { count: "exact" }],
    ["eq", "organization_id", "org"],
    ["eq", "location_id", "site"],
    ["gte", "diary_date", from],
    ["lte", "diary_date", to],
    ["order", "diary_date", { ascending: false }],
    ["limit", 30],
  ]);
  response.error = new Error("Read failed");
  await assert.rejects(loadDiaryHandovers("org", "site"), /Read failed/);
});
