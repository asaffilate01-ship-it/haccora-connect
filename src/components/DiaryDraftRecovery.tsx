import { useState } from "react";
import {
  canRecoverDiary,
  diaryFieldLabels,
  diaryFieldText,
  diaryRecoveryMessage,
  type DiaryEditor,
  type DiaryField,
} from "@/lib/diary-integrity";

export default function DiaryDraftRecovery({
  editor,
  onResolve,
}: {
  editor: DiaryEditor;
  onResolve: (fields: DiaryField[]) => void;
}) {
  const [selected, setSelected] = useState<DiaryField[]>([]);
  const recovery = editor.recovery;
  if (!recovery) return null;
  const sameDay = editor.ready && editor.day === recovery.day;
  const canUse = canRecoverDiary(editor);
  return (
    <section
      aria-label="Recover diary edits"
      className="rounded-lg border border-border bg-muted/30 p-4 space-y-3"
    >
      <h2 className="font-semibold">Your edits for {recovery.day}</h2>
      <p className="text-sm">{diaryRecoveryMessage(editor)}</p>
      {recovery.fields.map((field) => (
        <div key={field} className="space-y-1 border-t border-border pt-2 text-sm">
          <h3 className="font-semibold">{diaryFieldLabels[field]}</h3>
          <dl className="grid gap-2 sm:grid-cols-2">
            {sameDay && (
              <div className="min-w-0">
                <dt className="text-muted-foreground">Saved</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {diaryFieldText(editor.draft[field])}
                </dd>
              </div>
            )}
            <div className="min-w-0">
              <dt className="text-muted-foreground">Your edit</dt>
              <dd className="whitespace-pre-wrap break-words">
                {diaryFieldText(recovery.values[field])}
              </dd>
            </div>
          </dl>
          {canUse && (
            <label className="flex items-center gap-2 min-h-11">
              <input
                type="checkbox"
                checked={selected.includes(field)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, field]
                      : selected.filter((item) => item !== field),
                  )
                }
              />
              Use my edit to {diaryFieldLabels[field].toLowerCase()}
            </label>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {canUse && (
          <button
            type="button"
            className="btn-primary min-h-11 px-3"
            disabled={!selected.length}
            onClick={() => onResolve(selected)}
          >
            Use selected edits
          </button>
        )}
        <button type="button" className="btn-secondary min-h-11 px-3" onClick={() => onResolve([])}>
          {sameDay ? "Keep saved version" : "Dismiss these edits"}
        </button>
      </div>
    </section>
  );
}
