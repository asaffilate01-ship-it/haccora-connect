import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Lightbulb,
  Loader2,
  ShieldCheck,
  Thermometer,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { useAuth } from "@/lib/auth";
import { operationalDate, operationalDay } from "@/lib/operational-day";

export const Route = createFileRoute("/app/coach")({ component: ComplianceCoach });

type Action = {
  id: string;
  label: string;
  detail: string;
  to: string;
  priority: number;
  tone: "urgent" | "attention" | "good";
};

type CoachData = {
  openChecks: number;
  week: Array<{ key: string; label: string; count: number }>;
  openActions: Array<{ id: string; description: string; severity: string; due_at: string | null }>;
  excursions: number;
  openIncidents: number;
  adoptedMethods: number;
  expiringTraining: number;
  expiredTraining: number;
};

const emptyData: CoachData = {
  openChecks: 0,
  week: [],
  openActions: [],
  excursions: 0,
  openIncidents: 0,
  adoptedMethods: 0,
  expiringTraining: 0,
  expiredTraining: 0,
};

function ComplianceCoach() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select a location to review its evidence priorities.</p>;
  }
  return (
    <SiteCoach
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`}
      organizationId={user.organizationId}
      locationId={user.locationId}
    />
  );
}

function SiteCoach({ organizationId, locationId }: { organizationId: string; locationId: string }) {
  const { user } = useAuth();
  const [data, setData] = useState(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [day, setDay] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [loadedDay, setLoadedDay] = useState("");
  const requestId = useRef(0);
  const available = !loading && !error && loadedDay === day;

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setError("");
    const now = new Date(day + "T12:00:00Z");
    const periods = Array.from({ length: 7 }, (_, index) => {
      const key = operationalDate(now, "Europe/London", index - 6);
      return operationalDay(new Date(key + "T12:00:00Z"), "Europe/London");
    });
    const today = periods[6];
    const weekStart = periods[0].start;
    const thirtyDays = operationalDate(now, "Europe/London", 30);
    const count = { count: "exact" as const, head: true };

    const loadActions = (critical: boolean) => {
      const query = supabase
        .from("corrective_actions")
        .select("id,description,severity,due_at")
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .in("status", ["open", "in_progress"]);
      const bucket = critical
        ? query.eq("severity", "critical")
        : query.neq("severity", "critical");
      return bucket.order("due_at", { ascending: true, nullsFirst: false }).order("id").limit(6);
    };
    const loadTraining = (expired: boolean) => {
      const query = supabase
        .from("training_records")
        .select("id", count)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId);
      return expired
        ? query.lt("certificate_valid_to", today.date)
        : query.gte("certificate_valid_to", today.date).lte("certificate_valid_to", thirtyDays);
    };
    try {
      const [checks, dailyCounts, actions, excursions, incidents, methods, training, expired] =
        await Promise.all([
          supabase
            .from("checks")
            .select("id", count)
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .neq("status", "completed")
            .gte("created_at", today.start)
            .lt("created_at", today.end),
          Promise.all(
            periods.map((period) =>
              supabase
                .from("checks")
                .select("id", count)
                .eq("organization_id", organizationId)
                .eq("location_id", locationId)
                .eq("status", "completed")
                .gte("completed_at", period.start)
                .lt("completed_at", period.end),
            ),
          ),
          Promise.all([loadActions(true), loadActions(false)]),
          supabase
            .from("temperature_logs")
            .select("id", count)
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .in("status", ["out_of_range", "alert"])
            .gte("logged_at", weekStart)
            .lt("logged_at", today.end),
          supabase
            .from("incidents")
            .select("id", count)
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .neq("status", "closed"),
          supabase
            .from("site_safe_methods")
            .select("template_id", count)
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .eq("status", "active"),
          loadTraining(false),
          loadTraining(true),
        ]);

      if (request !== requestId.current) return;
      const counts = [checks, ...dailyCounts, excursions, incidents, methods, training, expired];
      if (counts.some((result) => result.error || result.count === null)) {
        throw new Error("Incomplete coach counts");
      }
      if (actions.some((bucket) => bucket.error || !bucket.data))
        throw new Error("Action evidence unavailable");
      setData({
        openChecks: checks.count ?? 0,
        week: periods.map((period, index) => ({
          key: period.date,
          label: new Date(period.date + "T12:00:00Z").toLocaleDateString("en-GB", {
            weekday: "short",
            timeZone: "Europe/London",
          }),
          count: dailyCounts[index].count ?? 0,
        })),
        openActions: actions.flatMap((bucket) => bucket.data ?? []),
        excursions: excursions.count ?? 0,
        openIncidents: incidents.count ?? 0,
        adoptedMethods: methods.count ?? 0,
        expiringTraining: training.count ?? 0,
        expiredTraining: expired.count ?? 0,
      });
      setLoadedDay(day);
    } catch {
      if (request !== requestId.current) return;
      setData(emptyData);
      setLoadedDay("");
      setError("Evidence could not be loaded. Refresh before reviewing compliance priorities.");
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [day, organizationId, locationId]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  useEffect(() => {
    const updateDay = () => setDay(operationalDate(new Date(), "Europe/London"));
    const timer = window.setInterval(updateDay, 60_000);
    window.addEventListener("focus", updateDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateDay);
    };
  }, []);

  const week = data.week;
  const maxDay = Math.max(1, ...week.map((day) => day.count));

  const actions = useMemo(() => {
    if (!available) return [];
    const result: Action[] = [];
    for (const action of data.openActions) {
      const overdue = action.due_at ? new Date(action.due_at) < new Date() : false;
      result.push({
        id: action.id,
        label: action.description,
        detail: `${action.severity} corrective action${overdue ? " · overdue" : ""}`,
        to: "/app/control-centre",
        priority: action.severity === "critical" ? 110 : overdue ? 100 : 70,
        tone: overdue || action.severity === "critical" ? "urgent" : "attention",
      });
    }
    if (data.openChecks)
      result.push({
        id: "checks",
        label: `Complete ${data.openChecks} open check${data.openChecks === 1 ? "" : "s"}`,
        detail: "Finish the records assigned for today's shift",
        to: "/app/checks",
        priority: 80,
        tone: "attention",
      });
    if (data.excursions)
      result.push({
        id: "temperature",
        label: `Review ${data.excursions} temperature exception${data.excursions === 1 ? "" : "s"}`,
        detail: "Confirm product decisions and corrective action",
        to: "/app/temperature",
        priority: 85,
        tone: "urgent",
      });
    if (data.openIncidents)
      result.push({
        id: "incidents",
        label: `Review ${data.openIncidents} open incident${data.openIncidents === 1 ? "" : "s"}`,
        detail: "Close only after follow-up evidence is complete",
        to: "/app/incidents",
        priority: 65,
        tone: "attention",
      });
    if (data.expiredTraining)
      result.push({
        id: "training-expired",
        label: `Review ${data.expiredTraining} training record(s) with passed expiry dates`,
        detail: "Check renewal or replacement evidence in the training register",
        to: "/app/training",
        priority: 90,
        tone: "urgent",
      });
    if (data.expiringTraining)
      result.push({
        id: "training",
        label: `${data.expiringTraining} training record${data.expiringTraining === 1 ? "" : "s"} expire soon`,
        detail: "Review certificates due within 30 days",
        to: "/app/training",
        priority: 50,
        tone: "attention",
      });
    if (!result.length)
      result.push({
        id: "clear",
        label: "No priorities found in this view",
        detail: "Review the underlying records; this is not an assurance of compliance",
        to: "/app/today",
        priority: 1,
        tone: "good",
      });
    return result.sort((a, b) => b.priority - a.priority).slice(0, 5);
  }, [available, data]);

  return (
    <div className="p-5 md:p-8 max-w-6xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">COMPLIANCE COACH</div>
          <h1 className="mt-1">Know what to do next</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            UK calendar-day priorities from visible site records. No generic score and no
            AI-generated food-safety advice.
          </p>
        </div>
        <button
          className="btn-secondary px-4 py-2 text-sm"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : "Refresh"}
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,.7fr)]">
        <section className="surface overflow-hidden" aria-labelledby="coach-actions-title">
          <div className="border-b border-border p-5">
            <div className="flex items-center gap-2">
              <Lightbulb size={18} />
              <h2 id="coach-actions-title" className="text-lg">
                Priorities now
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Prioritised from visible records and the six earliest deadlines in each of the
              critical and other open-action groups.
            </p>
          </div>
          <div className="divide-y divide-border">
            {!available && (
              <p role="status" className="p-5 text-sm text-muted-foreground">
                {loading ? "Loading evidence…" : "Priorities unavailable. Refresh evidence."}
              </p>
            )}
            {actions.map((action, index) => (
              <Link
                key={action.id}
                to={action.to as never}
                className="flex items-center gap-3 p-4 hover:bg-muted/60"
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black ${
                    action.tone === "urgent"
                      ? "bg-destructive/10 text-destructive"
                      : action.tone === "good"
                        ? "bg-success/10 text-success"
                        : "bg-warning/15 text-warning-foreground"
                  }`}
                >
                  {action.tone === "good" ? <CheckCircle2 size={16} /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block break-words text-sm">{action.label}</strong>
                  <span className="block break-words text-xs text-muted-foreground">
                    {action.detail}
                  </span>
                </span>
                <ArrowRight size={15} className="shrink-0" />
              </Link>
            ))}
          </div>
        </section>

        <section className="surface p-5" aria-labelledby="momentum-title">
          <h2 id="momentum-title" className="text-lg">
            Seven-day momentum
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Completed checks, not an official hygiene rating.
          </p>
          <div className="mt-5 flex h-36 items-end gap-2" aria-label="Completed checks by day">
            {!available && <p className="text-xs text-muted-foreground">Evidence unavailable</p>}
            {(available ? week : []).map((day) => (
              <div
                key={day.key}
                className="flex h-full flex-1 flex-col items-center justify-end gap-2"
              >
                <span className="text-[10px] font-bold tabular-nums">{day.count}</span>
                <div className="flex h-24 w-full items-end rounded-md bg-muted/70 overflow-hidden">
                  <div
                    className="w-full rounded-md bg-success transition-all"
                    style={{
                      height: `${(day.count / maxDay) * 100}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground">{day.label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Evidence coverage">
        <Metric
          icon={<ClipboardCheck size={16} />}
          value={available ? week.reduce((sum, item) => sum + item.count, 0) : null}
          label="Checks in 7 days"
        />
        <Metric
          icon={<BookOpenCheck size={16} />}
          value={available ? data.adoptedMethods : null}
          label="Active safe methods"
        />
        <Metric
          icon={<Thermometer size={16} />}
          value={available ? data.excursions : null}
          label="Temperature exceptions in 7 days"
          warn={available && data.excursions > 0}
        />
        <Metric
          icon={<GraduationCap size={16} />}
          value={available ? data.expiringTraining + data.expiredTraining : null}
          label="Training expiry passed or due in 30 days"
          warn={available && data.expiringTraining + data.expiredTraining > 0}
        />
      </section>

      <section className="surface p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={17} /> <h2 className="text-base">Quick evidence capture</h2>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <QuickLink to="/app/checks" label="Complete a check" />
          <QuickLink to="/app/temperature" label="Log temperature" />
          <QuickLink to="/app/incidents" label="Report an incident" />
          <QuickLink to="/app/diary" label="Open daily diary" />
        </div>
      </section>

      {user && ["owner", "manager", "chef"].includes(user.role) && (
        <section className="surface space-y-3 p-4 sm:p-5">
          <h2 className="text-base">Prepare a governed AI review</h2>
          <p className="text-xs text-muted-foreground">
            Open a suggested question for review. The assistant uses organisation evidence and will
            not submit anything without your confirmation.
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            <Link
              to="/app/ai-assistant"
              search={{ entry: "inspection" }}
              className="btn-secondary min-h-11 px-3 text-sm"
            >
              Inspection preparation <ArrowRight size={15} />
            </Link>
            <Link
              to="/app/ai-assistant"
              search={{ entry: "incident" }}
              className="btn-secondary min-h-11 px-3 text-sm"
            >
              Incident follow-up <ArrowRight size={15} />
            </Link>
            <Link
              to="/app/ai-assistant"
              search={{ entry: "training" }}
              className="btn-secondary min-h-11 px-3 text-sm"
            >
              Training review <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      )}
      <p className="flex gap-2 text-xs text-muted-foreground">
        <AlertTriangle size={14} className="shrink-0" /> This coach organises recorded evidence. It
        does not issue an FHRS/FHIS rating, certify compliance or replace official guidance and
        competent judgement.
      </p>
    </div>
  );
}

function Metric({
  icon,
  value,
  label,
  warn = false,
}: {
  icon: React.ReactNode;
  value: number | null;
  label: string;
  warn?: boolean;
}) {
  return (
    <article className={`surface p-4 ${warn ? "border-warning/40" : ""}`}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon} {label}
      </div>
      <div className="mt-2 text-2xl font-black tabular-nums">{value ?? "—"}</div>
    </article>
  );
}

function QuickLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to as never}
      className="flex items-center justify-between rounded-lg border border-border px-3 py-3 text-sm font-semibold hover:bg-muted"
    >
      {label} <ArrowRight size={14} />
    </Link>
  );
}
