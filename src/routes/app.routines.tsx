import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import {
  ROUTINE_REVIEW_FIELDS,
  validateRoutineReviews,
  routineKey,
  routineSteps,
  routineTitle,
  type RoutinePhase,
  type RoutineStep,
  type SavedRoutineReview,
} from "@/lib/kitchen-routines";

export const Route = createFileRoute("/app/routines")({ component: RoutinesPage });

const phases: { id: RoutinePhase; label: string }[] = [
  { id: "open", label: "1. Opening" },
  { id: "service", label: "2. Service" },
  { id: "close", label: "3. Closing" },
];

function RoutinesPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select a kitchen to review its daily routine.</p>;
  }
  return <SiteRoutine key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />;
}

function SiteRoutine() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const [day, setDay] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [phase, setPhase] = useState<RoutinePhase>("open");
  const [reviews, setReviews] = useState<SavedRoutineReview[]>([]);
  const [loadedDay, setLoadedDay] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<RoutineStep | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);
  const lock = useRef(false);
  const currentDay = useRef(day);
  currentDay.current = day;
  const mounted = useRef(false);
  const ready = !loading && loadedDay === day;
  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoadedDay("");
    setLoading(true);
    setError("");
    setReviews([]);
    try {
      if (!organizationId || !locationId) throw new Error("Workspace required");
      const period = operationalDay(new Date(day + "T12:00:00Z"), "Europe/London");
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
      if (request !== requestId.current) return;
      if (result.error || !result.data || result.count !== result.data.length) {
        throw new Error("Routine evidence unavailable");
      }
      setReviews(
        validateRoutineReviews(result.data, result.count, {
          organizationId,
          locationId,
          day,
          ...period,
        }),
      );
      setLoadedDay(day);
    } catch {
      if (request === requestId.current)
        setError("Routine records unavailable. Refresh before recording.");
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, day]);
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      requestId.current += 1;
    };
  }, [load]);
  useEffect(() => {
    const checkDay = () => {
      const next = operationalDate(new Date(), "Europe/London");
      if (next === currentDay.current) return;
      currentDay.current = next;
      requestId.current += 1;
      setSelected(null);
      setNote("");
      setMessage("");
      setDay(next);
    };
    const timer = window.setInterval(checkDay, 60000);
    window.addEventListener("focus", checkDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", checkDay);
    };
  }, []);
  const reviewFor = (step: RoutineStep) =>
    reviews.find((item) => item.title === routineTitle(step) && item.note?.trim());
  const record = async () => {
    if (
      !user ||
      !organizationId ||
      !locationId ||
      user.role === "inspector" ||
      !ready ||
      !selected ||
      lock.current ||
      note.trim().length < 12 ||
      reviewFor(selected)
    )
      return;
    if (day !== operationalDate(new Date(), "Europe/London")) {
      setError("The UK operating date changed. Refresh before saving.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data, error } = await supabase
        .from("checks")
        .insert({
          organization_id: organizationId,
          location_id: locationId,
          user_id: user.id,
          title: routineTitle(selected),
          kind: "routine",
          status: "completed",
          completed_at: new Date().toISOString(),
          note: note.trim(),
          idempotency_key: routineKey(locationId, day, selected),
        })
        .select("id")
        .single();
      if (!mounted.current || currentDay.current !== day) return;
      if (error || !data?.id) throw new Error("Routine review not confirmed");
      setSelected(null);
      setNote("");
      setMessage("Review saved to this kitchen.");
      await load();
    } catch {
      if (mounted.current && currentDay.current === day) {
        await load();
        if (mounted.current && currentDay.current === day) {
          setError("Review not confirmed. Check the saved records before retrying.");
        }
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  if (!user) return null;
  return (
    <div className="space-y-5 p-4 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Daily kitchen controls</div>
          <h1 className="mt-1 text-3xl">Open · Service · Close</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {user.location} · {day} (UK date). Confirm only controls you have actually reviewed.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || loading}
          onClick={() => void load()}
          className="btn-secondary min-h-11"
        >
          Refresh evidence
        </button>
      </header>
      <section className="surface space-y-2 p-4">
        <p className="font-semibold">
          {ready
            ? `${routineSteps.filter(reviewFor).length} of ${routineSteps.length} reviews recorded`
            : "Review evidence unavailable"}
        </p>
        <p className="text-xs text-muted-foreground">
          These are review attestations, not proof that every task or critical limit has passed. Use
          actual readings, cleaning completions and site-approved methods in the linked registers.
          Where a control is not applicable, document the reason against the approved site method.
          Previous one-tap routine records are retained separately.
        </p>
      </section>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {phases.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={phase === item.id}
            disabled={busy}
            onClick={() => {
              setPhase(item.id);
              setSelected(null);
              setNote("");
            }}
            className={`min-h-12 rounded-xl border p-3 text-sm font-semibold ${phase === item.id ? "border-primary bg-primary/10" : "border-border"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {routineSteps
          .filter((step) => step.phase === phase)
          .map((step) => {
            const saved = ready ? reviewFor(step) : undefined;
            const linked =
              step.to && step.nav && canAccess(user.role, step.nav, user.inspectorScopes);
            return (
              <article key={step.id} className="surface space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="font-semibold">{step.label}</h2>
                  <span className="text-xs font-semibold">
                    {!ready ? "Unavailable" : saved ? "Review recorded" : "Needs review"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{step.guidance}</p>
                {saved && <p className="break-words text-sm">{saved.note}</p>}
                <div className="flex flex-wrap gap-2">
                  {linked && (
                    <Link to={step.to as never} className="btn-secondary min-h-11">
                      Open source register
                    </Link>
                  )}
                  {user.role !== "inspector" && !saved && (
                    <button
                      type="button"
                      disabled={!ready || busy}
                      className="btn-secondary min-h-11"
                      onClick={() => {
                        setSelected(step);
                        setNote("");
                      }}
                    >
                      Record review
                    </button>
                  )}
                </div>
                {selected?.id === step.id && !saved && (
                  <div className="space-y-2 rounded-lg border border-border p-3">
                    <label className="block text-sm">
                      Actual evidence reviewed, result and any action or not-applicable reason
                      <textarea
                        className="field mt-1 w-full"
                        value={note}
                        maxLength={2000}
                        onChange={(event) => setNote(event.target.value)}
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      If unsafe, do not treat this review as permission to continue service. Record
                      the exception in the source register and follow your corrective procedure.
                    </p>
                    <button
                      type="button"
                      disabled={busy || !ready || note.trim().length < 12}
                      className="btn-primary min-h-11"
                      onClick={() => void record()}
                    >
                      {busy ? "Saving…" : "Confirm review"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
      </div>
    </div>
  );
}
