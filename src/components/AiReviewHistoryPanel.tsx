import {
  AI_HISTORY_LIMIT,
  aiReviewPresets,
  aiReviewStatusLabel,
  type AiReviewHistory,
  type SavedAiReview,
} from "@/lib/ai-review-presets";

type Props = {
  history: AiReviewHistory | null;
  loading: boolean;
  error: string;
  busy: boolean;
  selectedId: string;
  onRefresh: () => void;
  onResume: (review: SavedAiReview) => void;
};

export function AiReviewHistoryPanel({
  history,
  loading,
  error,
  busy,
  selectedId,
  onRefresh,
  onResume,
}: Props) {
  const groups = history
    ? [
        {
          label: "Unresolved reviews",
          count: history.unresolvedCount,
          rows: history.unresolved,
        },
        { label: "Recent finished reviews", count: history.recentCount, rows: history.recent },
      ]
    : [];
  return (
    <aside className="min-w-0 space-y-4" aria-label="Saved AI reviews">
      <section className="surface space-y-4 p-4 sm:p-5">
        <div>
          <div className="eyebrow">Review recovery</div>
          <h2 className="font-display text-xl">Your reviews</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Continue a recorded review from this organisation. Opening a review does not start a new
            model run.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary min-h-11 w-full px-3 text-sm"
          disabled={loading || busy}
          onClick={onRefresh}
        >
          {loading ? "Checking saved reviews…" : "Refresh saved reviews"}
        </button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {loading && (
          <p role="status" className="text-sm text-muted-foreground">
            Loading recorded review metadata.
          </p>
        )}
        {!loading &&
          !error &&
          groups.map((group) => (
            <div key={group.label} className="space-y-2">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
                <h3 className="text-sm font-semibold">{group.label}</h3>
                <span className="text-xs tabular-nums text-muted-foreground">{group.count}</span>
              </div>
              {group.rows.length === 0 && (
                <p className="text-xs text-muted-foreground">No recorded reviews in this group.</p>
              )}
              <ul className="max-h-72 space-y-2 overflow-y-auto overscroll-contain pr-1">
                {group.rows.map((review) => (
                  <li key={review.runId} className="min-w-0">
                    <button
                      type="button"
                      aria-pressed={selectedId === review.runId}
                      disabled={busy}
                      onClick={() => onResume(review)}
                      className={`block min-h-12 w-full rounded-lg border p-3 text-left transition ${selectedId === review.runId ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
                    >
                      <span className="block break-words text-sm font-semibold">
                        {aiReviewPresets.find((preset) => preset.kind === review.kind)?.label}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Last recorded: {aiReviewStatusLabel(review.status)}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {new Date(review.createdAt).toLocaleString("en-GB", {
                          timeZone: "Europe/London",
                        })}{" "}
                        · {review.runId.slice(0, 8)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {group.count > AI_HISTORY_LIMIT && (
                <p className="text-xs text-muted-foreground">
                  Showing the latest {AI_HISTORY_LIMIT} of {group.count}. Older reviews are not
                  shown here.
                </p>
              )}
            </div>
          ))}
        <p className="text-xs text-muted-foreground">
          These are last recorded statuses, not live provider results. Select a review to verify its
          current state.
        </p>
      </section>
    </aside>
  );
}
