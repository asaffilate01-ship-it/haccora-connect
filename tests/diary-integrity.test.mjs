import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const source = await read("src/lib/diary-integrity.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  draftFromDiary,
  diaryLocked,
  diaryProblem,
  diaryValues,
  validDiaryDate,
  canSignDiary,
  diaryEditorReducer: reduce,
  initialDiaryEditor,
  changedDiaryFields,
  canRecoverDiary,
  confirmsDiaryWrite,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const record = {
  id: "saved",
  diary_date: "2026-11-27",
  opening_checks: { completed: true },
  closing_checks: { completed: false },
  problems: "Observed temperature exception",
  corrective_actions: "Reviewed stock and recorded action",
  signed_off_at: null,
  signed_off_by: null,
  updated_at: "2026-11-27T10:00:00.000Z",
};

test("diary drafts preserve saved evidence rather than starting blank", () => {
  const draft = draftFromDiary(record);
  assert.equal(draft.opening, true);
  assert.equal(draft.closing, false);
  assert.equal(draft.problems, record.problems);
  assert.equal(draft.actions, record.corrective_actions);
  assert.equal(draftFromDiary(null).opening, false);
  assert.equal(
    draftFromDiary({ ...record, opening_checks: { completed: "false" } }).opening,
    false,
  );
});

test("signed or partially signed diary entries are locked", () => {
  assert.equal(diaryLocked(null), false);
  assert.equal(diaryLocked(record), false);
  assert.equal(diaryLocked({ ...record, signed_off_by: "manager" }), true);
  assert.equal(diaryLocked({ ...record, signed_off_at: record.updated_at }), true);
});

test("manager sign-off requires both checks and corrective action for reported problems", () => {
  const draft = { ...draftFromDiary(record), closing: true };
  assert.equal(canSignDiary("owner", draft, record), true);
  assert.equal(canSignDiary("manager", draft, record), true);
  assert.equal(canSignDiary("staff", draft, record), false);
  assert.equal(canSignDiary("inspector", draft, record), false);
  assert.equal(canSignDiary("manager", { ...draft, opening: false }, record), false);
  assert.equal(canSignDiary("manager", { ...draft, closing: false }, record), false);
  assert.equal(canSignDiary("manager", { ...draft, actions: " " }, record), false);
  assert.equal(canSignDiary("manager", draft, { ...record, signed_off_by: "manager" }), false);
  assert.equal(diaryProblem({ ...draft, actions: " " }), "Corrective action required");
  assert.equal(diaryValues({ ...draft, problems: " note " }).problems, "note");
});

test("diary dates reject invalid and future dates", () => {
  assert.equal(validDiaryDate("2026-11-27", "2026-11-27"), true);
  assert.equal(validDiaryDate("2026-11-28", "2026-11-27"), false);
  assert.equal(validDiaryDate("2026-02-30", "2026-11-27"), false);
  assert.equal(validDiaryDate("2026-11-27T12:00:00Z", "2026-11-27"), false);
});

test("web and native forms read current site evidence and conditionally save unsigned records", async () => {
  assert.equal(await read("mobile/lib/diary-integrity.ts"), source);
  for (const path of ["src/routes/app.diary.tsx", "mobile/app/diary.tsx"]) {
    const route = await read(path);
    assert.match(route, /operationalDate\(new Date\(\), "Europe\/London"\)/);
    assert.match(route, /\.eq\("organization_id", organizationId\)/);
    assert.match(route, /\.eq\("location_id", locationId\)/);
    assert.match(route, /\.eq\("updated_at", record\.updated_at\)/);
    assert.match(route, /\.is\("signed_off_at", null\)/);
    assert.match(route, /\.is\("signed_off_by", null\)/);
    assert.match(route, /write\.select\(DIARY_FIELDS\)\.single\(\)/);
    assert.match(route, /Save not confirmed/);
    assert.doesNotMatch(route, /\.upsert\(/);
  }
  const web = await read("src/routes/app.diary.tsx");
  assert.match(web, /!confirmed \|\| !canSignDiary/);
  assert.match(web, /setConfirmed\(false\)/);
  const native = await read("mobile/app/diary.tsx");
  assert.match(native, /role === "inspector"/);
  assert.match(native, /useFocusEffect\(/);
});

const day = record.diary_date;
const readDay = (state, date = day) => reduce(state, { type: "read", day: date });
const loaded = (state, saved, date = day) =>
  reduce(state, { type: "loaded", day: date, record: saved });
const edit = (state, patch) => reduce(state, { type: "edit", patch });
const resolve = (state, use) => reduce(state, { type: "resolve", use });
const firstRead = () => loaded(readDay(initialDiaryEditor), record);

test("a failed write and failed reread retain local fields until a staff member reconciles them", () => {
  const local = edit(firstRead(), { problems: "Observed alarm", actions: "Called engineer" });
  let pending = readDay(local);
  assert.equal(pending.ready, false);
  assert.equal(canRecoverDiary(pending), false);
  assert.equal(resolve(pending, ["problems"]), pending);
  pending = readDay(pending);
  assert.deepEqual(pending.recovery.fields, ["problems", "actions"]);
  const newer = {
    ...record,
    problems: "Other shift's note",
    corrective_actions: "Other shift's action",
    closing_checks: { completed: true },
    updated_at: "2026-11-27T11:00:00Z",
  };
  const comparison = loaded(pending, newer);
  assert.equal(comparison.record.updated_at, newer.updated_at);
  assert.equal(edit(comparison, { actions: "unreviewed overwrite" }), comparison);
  const chosen = resolve(comparison, ["actions", "opening"]);
  assert.equal(chosen.record, newer);
  assert.deepEqual(changedDiaryFields(chosen), ["actions"]);
  assert.equal(chosen.draft.problems, newer.problems);
  assert.equal(chosen.draft.actions, "Called engineer");
  assert.equal(chosen.draft.closing, true);
  assert.deepEqual(resolve(comparison, []).draft, draftFromDiary(newer));
});

test("edits already present after a lost acknowledgement clear without another write", () => {
  const initial = loaded(readDay(initialDiaryEditor), null);
  const local = edit(initial, { opening: true, problems: "  Alarm  ", actions: "Reported" });
  const saved = { ...record, problems: "Alarm", corrective_actions: "Reported" };
  assert.equal(loaded(readDay(local), saved).recovery, null);
  assert.deepEqual(
    loaded(readDay(local), { ...saved, corrective_actions: "Different action" }).recovery.fields,
    ["actions"],
  );
  assert.deepEqual(changedDiaryFields(loaded(readDay(local), saved)), []);
});

test("signed and partially signed entries keep prior edits available only for copying", () => {
  const pending = readDay(edit(firstRead(), { actions: "Local note" }));
  for (const patch of [
    { signed_off_at: record.updated_at },
    { signed_off_by: "manager" },
    { signed_off_at: record.updated_at, signed_off_by: "manager" },
  ]) {
    const state = loaded(pending, { ...record, ...patch });
    assert.equal(state.recovery.values.actions, "Local note");
    assert.equal(canRecoverDiary(state), false);
    assert.equal(resolve(state, ["actions"]), state);
    assert.equal(edit(state, { closing: true }), state);
    assert.equal(resolve(state, []).recovery, null);
  }
});

test("a UK date rollover and workspace reset isolate yesterday's edits", () => {
  const local = edit(firstRead(), { opening: false, problems: "" });
  const next = "2026-11-28";
  const pending = readDay(local, next);
  assert.equal(loaded(pending, record), pending);
  const today = loaded(pending, null, next);
  assert.equal(today.recovery.day, day);
  assert.equal(canRecoverDiary(today), false);
  assert.equal(resolve(today, ["opening", "problems"]), today);
  assert.deepEqual(today.draft, draftFromDiary(null));
  assert.deepEqual(reduce(local, { type: "reset" }), initialDiaryEditor);
  const sameDay = resolve(loaded(readDay(local), record), ["opening", "problems"]);
  assert.equal(sameDay.draft.opening, false);
  assert.equal(sameDay.draft.problems, "");
});

test("confirmed writes match the reviewed entry, content and signature", () => {
  const draft = { ...draftFromDiary(record), problems: " " + record.problems + " " };
  assert.equal(confirmsDiaryWrite(record, null, day, draft, null), true);
  for (const patch of [
    { id: "wrong" },
    { diary_date: "2026-11-28" },
    { corrective_actions: "Different" },
    { opening_checks: {} },
    { updated_at: "invalid" },
    { signed_off_by: "manager" },
  ]) {
    assert.equal(confirmsDiaryWrite({ ...record, ...patch }, record, day, draft, null), false);
  }
  const signed = { ...record, signed_off_by: "manager", signed_off_at: record.updated_at };
  assert.equal(confirmsDiaryWrite(signed, record, day, draft, "manager"), true);
  assert.equal(confirmsDiaryWrite(signed, record, day, draft, "different"), false);
  assert.equal(
    confirmsDiaryWrite({ ...signed, signed_off_at: "invalid" }, record, day, draft, "manager"),
    false,
  );
});
