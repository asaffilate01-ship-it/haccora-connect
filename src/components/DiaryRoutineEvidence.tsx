import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDay } from "@/lib/operational-day";
import {
  ROUTINE_REVIEW_FIELDS,
  routineSteps,
  routineTitle,
  validateRoutineReviews,
  type SavedRoutineReview,
} from "@/lib/kitchen-routines";

const phases = [
  { id: "open", label: "Opening" },
  { id: "service", label: "Service" },
  { id: "close", label: "Closing" },
] as const;

export default function DiaryRoutineEvidence({
  organizationId,
  locationId,
  date,
  today,
}: {
  organizationId: string;
  locationId: string;
  date: string;
  today: string;
}) {
  const [rows, setRows] = useState<SavedRoutineReview[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const token = ++generation.current;
    setLoading(true);
    setRows(null);
    setError(false);
    try {
      const period = operationalDay(new Date(date + "T12:00:00Z"), "Europe/London");
      if (period.date !== date) throw new Error("Invalid diary date");
      const result = await supabase
        .from("checks")
        .select(ROUTINE_REVIEW_FIELDS, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("kind", "routine")
        .eq("status", "completed")
        .in("title", routineSteps.map(routineTitle))
        .gte("completed_at", period.start)
        .lt("completed_at", period.end)
        .order("completed_at", { ascending: false })
        .order("id")
        .limit(1000);
      if (token !== generation.current) return;
      if (result.error) throw result.error;
      setRows(
        validateRoutineReviews(result.data, result.count, {
          organizationId,
          locationId,
          day: date,
          ...period,
        }),
      );
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      if (token === generation.current) setLoading(false);
    }
  }, [organizationId, locationId, date]);

  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  return (
    <section aria-label="Recorded kitchen reviews" className="surface space-y-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Recorded kitchen reviews</h2>
          <p className="mt-1 text-xs text-muted-foreground">{date} · Selected premises</p>
        </div>
        <button
          type="button"
          disabled={loading}
          className="btn-secondary min-h-11"
          onClick={() => void load()}
        >
          Refresh routine evidence
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        Review attestations are not passed safety checks or proof of sign-off. This is the current
        register, not an immutable snapshot of evidence at the time of a diary signature. Review
        actual source readings, exceptions and approved site methods before signing.
      </p>
      {loading && <p role="status">Checking saved routine reviews…</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          Routine evidence unavailable. Do not interpret this as zero reviews. Refresh or use your
          authorised source records before signing.
        </p>
      )}
      {rows && (
        <div className="grid gap-2 sm:grid-cols-3">
          {phases.map((phase) => {
            const steps = routineSteps.filter((step) => step.phase === phase.id);
            const recorded = steps.flatMap((step) => {
              const review = rows.find((row) => row.title === routineTitle(step));
              return review ? [{ step, review }] : [];
            });
            return (
              <details key={phase.id} className="min-w-0 rounded-lg border border-border p-3">
                <summary className="min-h-11 cursor-pointer font-semibold">
                  {phase.label} · {recorded.length}/{steps.length} recorded
                </summary>
                {recorded.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No matching review records.</p>
                ) : (
                  <div className="space-y-3">
                    {recorded.map(({ step, review }) => (
                      <article key={review.id} className="space-y-1 border-t border-border pt-2">
                        <h3 className="text-sm font-semibold">{step.label}</h3>
                        <p className="text-xs text-muted-foreground">
                          {new Date(review.completed_at).toLocaleTimeString("en-GB", {
                            timeZone: "Europe/London",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          UK · Review recorded
                        </p>
                        <p className="whitespace-pre-wrap break-words text-sm">{review.note}</p>
                      </article>
                    ))}
                  </div>
                )}
              </details>
            );
          })}
        </div>
      )}
      {date === today && (
        <Link to="/app/routines" className="btn-secondary inline-flex min-h-11">
          Open today's kitchen reviews
        </Link>
      )}
    </section>
  );
}
