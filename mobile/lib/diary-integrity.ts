export const DIARY_FIELDS =
  "id,diary_date,opening_checks,closing_checks,problems,corrective_actions,signed_off_at,signed_off_by,updated_at";

export type DiaryRecord = {
  id: string;
  diary_date: string;
  opening_checks: unknown;
  closing_checks: unknown;
  problems: string;
  corrective_actions: string;
  signed_off_at: string | null;
  signed_off_by: string | null;
  updated_at: string;
};

export type DiaryDraft = {
  opening: boolean;
  closing: boolean;
  problems: string;
  actions: string;
};

export const emptyDiary: DiaryDraft = {
  opening: false,
  closing: false,
  problems: "",
  actions: "",
};

function completed(value: unknown) {
  return !!value && typeof value === "object" && "completed" in value && value.completed === true;
}

export function draftFromDiary(record: DiaryRecord | null): DiaryDraft {
  return record
    ? {
        opening: completed(record.opening_checks),
        closing: completed(record.closing_checks),
        problems: record.problems,
        actions: record.corrective_actions,
      }
    : { ...emptyDiary };
}

export function diaryLocked(record: DiaryRecord | null): boolean {
  return record !== null && (record.signed_off_at !== null || record.signed_off_by !== null);
}

export function diaryProblem(draft: DiaryDraft): string | null {
  if (draft.problems.trim() && !draft.actions.trim()) return "Corrective action required";
  if (draft.problems.length > 10000 || draft.actions.length > 10000) {
    return "Keep each diary note within 10,000 characters.";
  }
  return null;
}

export function diaryValues(draft: DiaryDraft) {
  return {
    opening_checks: { completed: draft.opening },
    closing_checks: { completed: draft.closing },
    problems: draft.problems.trim(),
    corrective_actions: draft.actions.trim(),
  };
}

export function validDiaryDate(day: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

export function canSignDiary(
  role: string | null,
  draft: DiaryDraft,
  record: DiaryRecord | null,
): boolean {
  return (
    (role === "owner" || role === "manager") &&
    !diaryLocked(record) &&
    draft.opening &&
    draft.closing &&
    !diaryProblem(draft)
  );
}

export const diaryFields = ["opening", "closing", "problems", "actions"] as const;
export type DiaryField = (typeof diaryFields)[number];
export const diaryFieldLabels: Record<DiaryField, string> = {
  opening: "Opening checks",
  closing: "Closing checks",
  problems: "Problems or unusual events",
  actions: "Corrective action",
};

export function diaryFieldText(value: boolean | string) {
  if (typeof value === "string") return value.trim() || "No note";
  return value ? "Completed" : "No completion recorded";
}

type DiaryRecovery = { day: string; values: DiaryDraft; fields: DiaryField[] };
export type DiaryEditor = {
  day: string;
  ready: boolean;
  record: DiaryRecord | null;
  draft: DiaryDraft;
  recovery: DiaryRecovery | null;
};
export const initialDiaryEditor: DiaryEditor = {
  day: "",
  ready: false,
  record: null,
  draft: emptyDiary,
  recovery: null,
};

export function changedDiaryFields(editor: DiaryEditor) {
  const saved = draftFromDiary(editor.record);
  return editor.ready ? diaryFields.filter((field) => editor.draft[field] !== saved[field]) : [];
}

export function canRecoverDiary(editor: DiaryEditor) {
  return editor.ready && editor.recovery?.day === editor.day && !diaryLocked(editor.record);
}

export function diaryRecoveryMessage(editor: DiaryEditor) {
  if (!editor.ready)
    return "Your edits are held on this screen. Refresh the saved diary to compare them.";
  if (editor.day !== editor.recovery?.day)
    return "These edits belong to a different diary date. You can copy them here.";
  if (diaryLocked(editor.record))
    return "This entry is signed or locked. Your edits are available to copy.";
  return "Select the edits to bring back into your draft. Other fields keep their saved values.";
}

export function confirmsDiaryWrite(
  saved: DiaryRecord | null,
  previous: DiaryRecord | null,
  day: string,
  draft: DiaryDraft,
  signer: string | null,
) {
  if (
    !saved?.id ||
    (previous && saved.id !== previous.id) ||
    saved.diary_date !== day ||
    !Number.isFinite(Date.parse(saved.updated_at))
  )
    return false;
  const values = draftFromDiary(saved);
  return (
    values.opening === draft.opening &&
    values.closing === draft.closing &&
    values.problems === draft.problems.trim() &&
    values.actions === draft.actions.trim() &&
    (signer === null
      ? !diaryLocked(saved)
      : saved.signed_off_by === signer &&
        !!saved.signed_off_at &&
        Number.isFinite(Date.parse(saved.signed_off_at)))
  );
}

type DiaryEditorAction =
  | { type: "reset" }
  | { type: "read"; day: string }
  | { type: "loaded" | "saved"; day: string; record: DiaryRecord | null }
  | { type: "edit"; patch: Partial<DiaryDraft> }
  | { type: "resolve"; use: DiaryField[] };

export function diaryEditorReducer(state: DiaryEditor, action: DiaryEditorAction): DiaryEditor {
  switch (action.type) {
    case "reset":
      return initialDiaryEditor;
    case "read": {
      const fields = changedDiaryFields(state);
      const recovery =
        state.recovery ?? (fields.length ? { day: state.day, values: state.draft, fields } : null);
      return { ...initialDiaryEditor, day: action.day, recovery };
    }
    case "loaded":
    case "saved": {
      if (action.day !== state.day) return state;
      const draft = draftFromDiary(action.record);
      let recovery = action.type === "saved" ? null : state.recovery;
      if (recovery && recovery.day === action.day) {
        const local = recovery.values;
        const fields = recovery.fields.filter((field) => {
          const value = local[field];
          return (typeof value === "string" ? value.trim() : value) !== draft[field];
        });
        recovery = fields.length ? { ...recovery, fields } : null;
      }
      return { day: action.day, ready: true, record: action.record, draft, recovery };
    }
    case "edit":
      if (!state.ready || state.recovery || diaryLocked(state.record)) return state;
      return { ...state, draft: { ...state.draft, ...action.patch } };
    case "resolve": {
      if (!state.recovery) return state;
      if (action.use.length === 0) return { ...state, recovery: null };
      if (!canRecoverDiary(state)) return state;
      const { fields, values } = state.recovery;
      const chosen = fields.filter((field) => action.use.includes(field));
      const patch = Object.fromEntries(chosen.map((field) => [field, values[field]]));
      return { ...state, draft: { ...state.draft, ...patch }, recovery: null };
    }
  }
}
