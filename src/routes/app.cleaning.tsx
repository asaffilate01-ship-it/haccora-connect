import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Loader2, Plus, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { useAuth } from "@/lib/auth";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import {
  cleaningContactMinutes,
  cleaningEvidenceOverview,
  cleaningReviewFilters,
  cleaningReviewLabel,
  cleaningMethodsForReview,
  type CleaningReviewFilter,
  latestCleaningCompletions,
  validCleaningNote,
  type CleaningCompletion,
  type CleaningResult,
} from "@/lib/cleaning-evidence";

export const Route = createFileRoute("/app/cleaning")({ component: CleaningPage });
type Task = {
  id: string;
  area: string;
  instruction: string;
  chemical: string | null;
  contact_minutes: number | null;
  frequency: string;
  colour_code: string | null;
  active: boolean;
};
const frequencies = ["each_shift", "daily", "weekly", "monthly", "as_needed"];

function CleaningPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select a kitchen to review its cleaning schedule.</p>;
  }
  return <SiteCleaning key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />;
}

function SiteCleaning() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const manager = user?.role === "owner" || user?.role === "manager";
  const canRecord = user?.role !== "inspector" && user?.serviceStatus === "active";
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completions, setCompletions] = useState<CleaningCompletion[]>([]);
  const [day, setDay] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [loadedDay, setLoadedDay] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [message, setMessage] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const requestId = useRef(0);
  const writeLock = useRef(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<CleaningReviewFilter>("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    area: "",
    instruction: "",
    chemical: "",
    contact: "",
    frequency: "daily",
    colour: "",
  });
  const ready = !loading && !loadError && loadedDay === day;
  const load = useCallback(async () => {
    const request = ++requestId.current;
    const isCurrent = () => request === requestId.current;
    setLoading(true);
    setLoadError(false);
    setLoadedDay("");
    setTasks([]);
    setCompletions([]);
    try {
      if (!organizationId || !locationId) throw new Error("Workspace required");
      const period = operationalDay(new Date(day + "T12:00:00Z"), "Europe/London");
      const [taskRows, completionRows] = await Promise.all([
        readEvidencePages<Task>(
          (from, to) =>
            supabase
              .from("cleaning_tasks")
              .select("*", { count: "exact" })
              .eq("organization_id", organizationId)
              .or(`location_id.eq.${locationId},location_id.is.null`)
              .eq("active", true)
              .order("area")
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<CleaningCompletion>(
          (from, to) =>
            supabase
              .from("cleaning_completions")
              .select("id,task_id,completed_at,result,notes,idempotency_key", { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .gte("completed_at", period.start)
              .lt("completed_at", period.end)
              .order("completed_at", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
      ]);
      if (!isCurrent()) return;
      latestCleaningCompletions(completionRows);
      setTasks(taskRows);
      setCompletions(completionRows);
      setLoadedDay(day);
    } catch {
      if (isCurrent()) setLoadError(true);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [organizationId, locationId, day]);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);
  useEffect(() => {
    const checkDay = () => setDay(operationalDate(new Date(), "Europe/London"));
    const timer = window.setInterval(checkDay, 60_000);
    window.addEventListener("focus", checkDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", checkDay);
    };
  }, []);
  const latest = useMemo(() => latestCleaningCompletions(completions), [completions]);
  const overview = useMemo(() => cleaningEvidenceOverview(tasks, latest), [tasks, latest]);
  const visibleTasks = cleaningMethodsForReview(tasks, overview.statuses, filter, search);

  const write = async (id: string, task: () => Promise<void>) => {
    if (!ready || writeLock.current || !canRecord) return;
    if (day !== operationalDate(new Date(), "Europe/London")) {
      setError("The UK operating day changed. Refresh before recording.");
      return;
    }
    writeLock.current = true;
    setBusy(id);
    setError(null);
    setMessage("");
    try {
      await task();
      await load();
    } catch {
      await load();
      setError("The change was not confirmed. Check refreshed evidence before retrying.");
    } finally {
      writeLock.current = false;
      setBusy(null);
    }
  };

  const addTask = async () => {
    if (!user || !organizationId || !locationId || !manager) return;
    if (form.area.trim().length < 2 || form.instruction.trim().length < 3) {
      setError("Area and cleaning instruction are required.");
      return;
    }
    const contact = form.contact.trim() ? cleaningContactMinutes(form.contact) : null;
    if (form.contact.trim() && contact === null) {
      setError("Contact time must be a whole number from 0 to 1440 minutes.");
      return;
    }
    await write("new", async () => {
      const { data, error } = await supabase
        .from("cleaning_tasks")
        .insert({
          organization_id: organizationId,
          location_id: locationId,
          area: form.area.trim(),
          instruction: form.instruction.trim(),
          chemical: form.chemical.trim() || null,
          contact_minutes: contact,
          frequency: form.frequency,
          colour_code: form.colour.trim() || null,
          created_by: user.id,
        })
        .select("id")
        .single();
      if (error || !data?.id) throw new Error("Task not confirmed");
      setForm({
        area: "",
        instruction: "",
        chemical: "",
        contact: "",
        frequency: "daily",
        colour: "",
      });
      setOpen(false);
      setMessage("Cleaning method saved to this kitchen.");
    });
  };
  const complete = async (task: Task, result: CleaningResult) => {
    if (!user || !organizationId || !locationId || !tasks.some((row) => row.id === task.id)) return;
    const note = notes[task.id] ?? "";
    if (!validCleaningNote(result, note)) {
      setError("Describe the issue or recleaning action in at least 10 characters.");
      return;
    }
    await write(task.id, async () => {
      const { data, error } = await supabase
        .from("cleaning_completions")
        .insert({
          organization_id: organizationId,
          location_id: locationId,
          task_id: task.id,
          task_area_snapshot: task.area,
          completed_by: user.id,
          completed_at: new Date().toISOString(),
          idempotency_key: crypto.randomUUID(),
          result,
          notes: note.trim() || null,
        })
        .select("id")
        .single();
      if (error || !data?.id) throw new Error("Cleaning evidence not confirmed");
      setNotes((previous) => ({ ...previous, [task.id]: "" }));
      setMessage(
        result === "issue_reported"
          ? "Issue saved. Follow the corrective procedure."
          : "Cleaning evidence saved.",
      );
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-red-700">
            Cleaning schedule
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Clean safely</h1>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
            Configure site-specific methods, chemicals and contact times, then retain named
            completion evidence.
          </p>
        </div>
        {manager && canRecord && (
          <button
            disabled={!ready || !!busy}
            onClick={() => setOpen((value) => !value)}
            className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="mr-1 inline h-4 w-4" />
            Add task
          </button>
        )}
      </header>
      <section className="surface flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <div>
          <p className="font-semibold">
            {user?.location} · {day} (UK date)
          </p>
          <p className="text-xs text-muted-foreground">
            Shared methods apply to this kitchen; completion records are for this site only.
          </p>
        </div>
        <button
          type="button"
          disabled={!!busy || loading}
          className="btn-secondary min-h-11"
          onClick={() => void load()}
        >
          Refresh evidence
        </button>
      </section>
      {open && manager && canRecord && (
        <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
          <input
            className="rounded-lg border px-3 py-2 text-xs"
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
            aria-label="Area or equipment"
            maxLength={160}
            placeholder="Area or equipment"
          />
          <input
            className="rounded-lg border px-3 py-2 text-xs md:col-span-2"
            value={form.instruction}
            onChange={(e) => setForm({ ...form, instruction: e.target.value })}
            aria-label="Approved cleaning method"
            maxLength={2000}
            placeholder="Approved cleaning method"
          />
          <input
            className="rounded-lg border px-3 py-2 text-xs"
            value={form.chemical}
            onChange={(e) => setForm({ ...form, chemical: e.target.value })}
            aria-label="Approved chemical"
            placeholder="Approved chemical (optional)"
          />
          <input
            className="rounded-lg border px-3 py-2 text-xs"
            type="number"
            min="0"
            max="1440"
            step="1"
            aria-label="Chemical contact minutes"
            value={form.contact}
            onChange={(e) => setForm({ ...form, contact: e.target.value })}
            placeholder="Contact minutes"
          />
          <select
            className="rounded-lg border px-3 py-2 text-xs"
            aria-label="Cleaning frequency"
            value={form.frequency}
            onChange={(e) => setForm({ ...form, frequency: e.target.value })}
          >
            {frequencies.map((value) => (
              <option key={value} value={value}>
                {value.replace("_", " ")}
              </option>
            ))}
          </select>
          <input
            className="rounded-lg border px-3 py-2 text-xs"
            value={form.colour}
            onChange={(e) => setForm({ ...form, colour: e.target.value })}
            aria-label="Colour code"
            placeholder="Colour code (optional)"
          />
          <button
            disabled={!!busy || !ready}
            onClick={() => void addTask()}
            className="rounded-lg bg-red-700 px-4 py-2 text-xs font-extrabold text-white md:col-span-2"
          >
            {busy === "new" ? "Saving…" : "Save cleaning task"}
          </button>
        </section>
      )}
      {message && (
        <p role="status" className="surface p-3 text-sm">
          {message}
        </p>
      )}
      {loadError && (
        <p role="alert" className="surface p-4 text-sm">
          Cleaning evidence is unavailable or incomplete. Refresh before recording results.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-bold text-red-800">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Today’s records do not determine weekly, monthly or per-shift due status. A recorded result
        is not automatic sign-off of the cleaning schedule.
      </p>
      {ready && (
        <section className="surface space-y-3 p-4" aria-label="Daily cleaning evidence">
          <h2 className="text-sm font-extrabold">Today’s evidence overview</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["Satisfactory", overview.counts.satisfactory],
              ["Recleaned", overview.counts.recleaned],
              ["Latest issue", overview.counts.issue_reported],
              ["Needs review", overview.needsReview],
              ["No result today", overview.counts.missing],
              ["Active methods", overview.total],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <strong className="text-xl tabular-nums">{count}</strong>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 text-xs font-semibold">
              Find cleaning method
              <input
                type="search"
                maxLength={100}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search area, method or chemical"
                className="mt-1 min-h-11 w-full rounded-lg border bg-background px-3 text-sm"
              />
            </label>
            {search.length > 0 && (
              <button
                type="button"
                className="btn-secondary min-h-11"
                onClick={() => setSearch("")}
              >
                Clear search
              </button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Reported issues and unverified records appear first.
          </p>
          <div className="flex flex-wrap gap-2" aria-label="Filter cleaning evidence">
            {cleaningReviewFilters.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                className={`btn-secondary min-h-11 ${filter === item.id ? "ring-2 ring-red-700" : ""}`}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            Showing {visibleTasks.length} of {overview.total} active methods. These are the latest
            recorded results for today, not schedule sign-off or closure of corrective actions.
          </p>
        </section>
      )}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
          Loading schedule…
        </div>
      ) : !ready ? null : (
        <section className="grid gap-3 md:grid-cols-2">
          {visibleTasks.map((task) => {
            const last = latest.get(task.id);
            return (
              <article
                key={task.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 text-red-700" />
                    <div>
                      <h2 className="text-sm font-extrabold">{task.area}</h2>
                      <p className="text-[9px] font-black uppercase tracking-wider text-red-700">
                        {task.frequency.replace("_", " ")}
                      </p>
                    </div>
                  </div>
                  <p className="max-w-32 text-right text-[9px] leading-4 text-slate-500">
                    {last
                      ? `Today: ${new Date(last.completed_at).toLocaleTimeString("en-GB", { timeZone: "Europe/London" })}`
                      : "No result today"}
                  </p>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-700">{task.instruction}</p>
                <p className="mt-2 text-[10px] leading-4 text-slate-500">
                  {task.chemical || "Use the approved site method"}
                  {task.contact_minutes !== null
                    ? ` · ${task.contact_minutes} min contact time`
                    : ""}
                  {task.colour_code ? ` · ${task.colour_code}` : ""}
                </p>
                <p className="mt-3 text-sm font-semibold">
                  {cleaningReviewLabel(overview.statuses.get(task.id) ?? "missing")}
                </p>
                {last?.notes && <p className="mt-1 break-words text-xs">{last.notes}</p>}
                {canRecord && (
                  <div className="mt-3 space-y-2">
                    <label className="block text-sm">
                      Actual outcome or corrective action
                      <textarea
                        className="field mt-1 w-full"
                        value={notes[task.id] ?? ""}
                        maxLength={2000}
                        disabled={!!busy}
                        onChange={(event) =>
                          setNotes((previous) => ({ ...previous, [task.id]: event.target.value }))
                        }
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void complete(task, "satisfactory")}
                        className="btn-secondary min-h-11"
                      >
                        <CheckCircle2 size={14} /> Satisfactory
                      </button>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void complete(task, "recleaned")}
                        className="btn-secondary min-h-11"
                      >
                        Recleaned
                      </button>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void complete(task, "issue_reported")}
                        className="btn-secondary min-h-11"
                      >
                        Report issue
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Follow the approved method and contact time. Recleaning and issue reports
                      require a note; use{" "}
                      <Link to="/app/control-centre" className="underline">
                        corrective actions
                      </Link>{" "}
                      to review unresolved risks.
                    </p>
                  </div>
                )}
              </article>
            );
          })}
          {tasks.length > 0 && visibleTasks.length === 0 && (
            <p className="surface p-4 text-sm md:col-span-2">
              No methods match your search and review filter.
            </p>
          )}
          {tasks.length === 0 && (
            <div className="rounded-xl border border-dashed p-10 text-center text-xs text-slate-500 md:col-span-2">
              No cleaning tasks configured. Add the methods used at this premises.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
