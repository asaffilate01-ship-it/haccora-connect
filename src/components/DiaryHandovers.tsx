import { useEffect, useState } from "react";
import { ChevronDown, History } from "lucide-react";
import {
  diaryDateLabel,
  handoverFilters,
  loadDiaryHandovers,
  matchesHandoverFilter,
  type HandoverFilter,
} from "@/lib/diary-handover";

type Props = {
  organizationId: string;
  locationId: string;
  revision: number;
  onOpenDiary: (day: string) => void;
  disabled: boolean;
};

export default function DiaryHandovers(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <section className="surface overflow-hidden">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-3 p-4 text-left text-base font-bold sm:px-6"
        >
          <History aria-hidden="true" className="size-5 text-muted-foreground" />
          Recent diary handovers
          <ChevronDown
            aria-hidden="true"
            className={`ml-auto size-4 ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {open && <HandoverList key={props.revision} {...props} />}
    </section>
  );
}

function HandoverList({ organizationId, locationId, onOpenDiary, disabled }: Props) {
  const [history, setHistory] = useState<Awaited<ReturnType<typeof loadDiaryHandovers>> | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState<HandoverFilter>("All entries");
  useEffect(() => {
    let current = true;
    loadDiaryHandovers(organizationId, locationId).then(
      (result) => {
        if (current) setHistory(result);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [organizationId, locationId, revision]);

  const visible = history?.entries.filter((entry) => matchesHandoverFilter(entry, filter)) ?? [];
  return (
    <div className="space-y-3 border-t border-border p-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {history
            ? `${diaryDateLabel(history.from)} – ${diaryDateLabel(history.to)}`
            : "Last 30 UK calendar days"}
        </p>
        <button
          type="button"
          className="btn-secondary min-h-11 px-3 text-sm"
          disabled={!history && !failed}
          onClick={() => {
            setHistory(null);
            setFailed(false);
            setRevision((value) => value + 1);
          }}
        >
          Refresh handovers
        </button>
      </div>
      {failed ? (
        <p role="alert">Handovers unavailable. Refresh to try again.</p>
      ) : !history ? (
        <p role="status">Loading handovers…</p>
      ) : history.entries.length === 0 ? (
        <p role="status">No saved entries visible for this period.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter diary handovers">
            {handoverFilters.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={filter === option}
                className={`min-h-11 px-3 text-sm ${filter === option ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setFilter(option)}
              >
                {option} (
                {history.entries.filter((entry) => matchesHandoverFilter(entry, option)).length})
              </button>
            ))}
          </div>
          {visible.length === 0 && <p role="status">No entries match this filter.</p>}
          {visible.map((entry) => (
            <details key={entry.id} className="rounded-lg border border-border">
              <summary className="min-h-11 cursor-pointer p-3 text-sm">
                <strong>{diaryDateLabel(entry.day)}</strong> · {entry.signature}
                {entry.reportedProblem && (
                  <span className="font-semibold"> · Problem recorded</span>
                )}
              </summary>
              <dl className="grid gap-3 border-t border-border p-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Opening checks</dt>
                  <dd>{entry.opening ? "Completed" : "No completion recorded"}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Closing checks</dt>
                  <dd>{entry.closing ? "Completed" : "No completion recorded"}</dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="font-semibold">Problems or unusual events</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {entry.problems.trim() || "None recorded"}
                  </dd>
                </div>
                <div className="min-w-0 sm:col-span-2">
                  <dt className="font-semibold">Corrective action</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {entry.actions.trim() || "None recorded"}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                disabled={disabled}
                className="btn-secondary mx-3 mb-3 min-h-11 px-3 text-sm"
                aria-label={`Open diary for ${diaryDateLabel(entry.day)}`}
                onClick={() => onOpenDiary(entry.day)}
              >
                Open this diary
              </button>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
