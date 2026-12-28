import { can as actionAllowed } from "@/lib/permissions";
import { operationalDay, operationalDate } from "@/lib/operational-day";
import { BusinessServicePrompt } from "@/components/BusinessServicePrompt";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { canAccess, useAuth, type NavKey, type Role } from "@/lib/auth";
import { Kitchens } from "@/components/Kitchens";
import { LiveMetrics } from "@/components/LiveMetrics";
import { createRefreshQueue } from "@/lib/refresh-queue";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  MapPin,
  DollarSign,
  Users,
  ChefHat,
  Thermometer,
  Wheat,
  Gavel,
  BookOpen,
  ClipboardList,
  Loader2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/app/")({
  component: DashboardRoute,
});

interface Task {
  canComplete: boolean;
  id: string;
  title: string;
  kind: string;
  time: string;
  status: "pending" | "overdue" | "done";
  who: string;
}
interface LiveAction {
  id: string;
  title: string;
  source: string;
  severity: "high" | "medium" | "low";
  created_at: string;
}
interface DashCounts {
  checksTotal: number;
  checksDone: number;
  checksOverdue: number;
  alerts: number;
  incidentsHigh: number;
  tempOut: number;
  trainingDue: number;
  recipes: number;
  brigade: number;
  tempOk: number;
  tempTotal: number;
  expiring: number;
  suppliers: number;
  poOpen: number;
  locations: number;
  shiftsToday: number;
  shiftStart: string | null;
  shiftEnd: string | null;
}

function evidenceScore(counts: DashCounts): number | null {
  const scores: number[] = [];
  if (counts.tempTotal > 0) scores.push((counts.tempOk / counts.tempTotal) * 100);
  if (counts.checksTotal > 0) scores.push((counts.checksDone / counts.checksTotal) * 100);
  return scores.length
    ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length)
    : null;
}

function DashboardRoute() {
  const { user } = useAuth();
  if (!user?.organizationId) return null;
  return <Dashboard key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />;
}

function Dashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskCount, setTaskCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [counts, setCounts] = useState<DashCounts>({
    checksDone: 0,
    checksOverdue: 0,
    checksTotal: 0,
    alerts: 0,
    incidentsHigh: 0,
    tempOut: 0,
    trainingDue: 0,
    recipes: 0,
    brigade: 0,
    tempOk: 0,
    tempTotal: 0,
    expiring: 0,
    suppliers: 0,
    poOpen: 0,
    locations: 0,
    shiftsToday: 0,
    shiftStart: null,
    shiftEnd: null,
  });

  const requestVersion = useRef(0);
  const load = useCallback(async () => {
    if (!user || !organizationId) return;
    const version = ++requestVersion.current;
    try {
      setLoading(true);
      setLoadError("");
      const nowDate = new Date();
      const day = operationalDay(nowDate, "Europe/London");
      const in7 = operationalDate(nowDate, "Europe/London", 7);
      let q = supabase
        .from("checks")
        .select("id, title, kind, status, completed_at, created_at, user_id, location_id", {
          count: "exact",
        })
        .eq("organization_id", organizationId)
        .gte("created_at", day.start)
        .lt("created_at", day.end)
        .order("created_at", { ascending: true })
        .order("id")
        .limit(20);
      if (user.role === "staff") q = q.eq("user_id", user.id);
      const checkCount = () => {
        let count = supabase
          .from("checks")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .gte("created_at", day.start)
          .lt("created_at", day.end);
        if (user.role === "staff") count = count.eq("user_id", user.id);
        return count;
      };
      const [{ data, count: totalTasks, error: taskError }, completedQ, overdueQ] =
        await Promise.all([
          q,
          checkCount().eq("status", "completed").not("completed_at", "is", null),
          checkCount()
            .eq("status", "pending")
            .lt("created_at", new Date(nowDate.getTime() - 6 * 3600_000).toISOString()),
        ]);
      const now = Date.now();
      const userIds = Array.from(new Set((data ?? []).map((r: any) => r.user_id).filter(Boolean)));
      const { data: profs } = userIds.length
        ? await supabase.from("profiles").select("id, full_name").in("id", userIds)
        : { data: [] as { id: string; full_name: string | null }[] };
      const nameById = new Map((profs ?? []).map((p: any) => [p.id, p.full_name]));
      const rows: Task[] = (data ?? []).map((r: any) => {
        const created = new Date(r.created_at);
        const status: Task["status"] =
          r.status === "completed"
            ? "done"
            : now - created.getTime() > 6 * 3600_000
              ? "overdue"
              : "pending";
        return {
          id: r.id,
          canComplete:
            user.serviceStatus === "active" &&
            !!user.locationId &&
            user.locationId === r.location_id &&
            r.user_id === user.id &&
            r.status === "pending" &&
            !r.completed_at,
          title: r.title,
          kind: r.kind,
          time: created.toLocaleTimeString("en-GB", {
            timeZone: "Europe/London",
            hour: "2-digit",
            minute: "2-digit",
          }),
          status,
          who: (nameById.get(r.user_id) ?? "").split(" ")[0] || "—",
        };
      });
      if (version !== requestVersion.current) return;
      setTasks(rows);
      setTaskCount(totalTasks);

      // Live aggregate counts for role dashboards
      const [
        alertsQ,
        incHighQ,
        tempOutQ,
        tempOkQ,
        tempTotalQ,
        recipesQ,
        brigadeQ,
        expiringQ,
        supQ,
        poOpenQ,
        trainingDueQ,
        locationsQ,
        shiftsQ,
      ] = await Promise.all([
        supabase
          .from("alerts")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .is("read_at", null),
        supabase
          .from("incidents")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("severity", "high")
          .neq("status", "closed"),
        supabase
          .from("temperature_logs")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .in("status", ["out_of_range", "alert"])
          .gte("logged_at", day.start)
          .lt("logged_at", day.end),
        supabase
          .from("temperature_logs")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "in_range")
          .gte("logged_at", day.start)
          .lt("logged_at", day.end),
        supabase
          .from("temperature_logs")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .gte("logged_at", day.start)
          .lt("logged_at", day.end),
        supabase
          .from("recipes")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId),
        supabase
          .from("organization_memberships" as any)
          .select("user_id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "active")
          .in("role", ["chef", "staff"]),
        supabase
          .from("expiry_items")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("status", "active")
          .lte("expires_on", in7),
        supabase
          .from("suppliers")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId),
        supabase
          .from("purchase_orders")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .in("status", ["draft", "sent", "partial"]),
        supabase
          .from("training_records")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .is("completed_at", null),
        supabase
          .from("locations")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("is_active", true),
        supabase
          .from("shifts")
          .select("start_time,end_time", { count: "exact" })
          .eq("organization_id", organizationId)
          .eq("shift_date", day.date)
          .order("start_time", { ascending: true })
          .limit(1000),
      ]);
      if (version !== requestVersion.current) return;
      const aggregateResults = [
        alertsQ,
        incHighQ,
        tempOutQ,
        tempOkQ,
        tempTotalQ,
        recipesQ,
        brigadeQ,
        expiringQ,
        supQ,
        poOpenQ,
        trainingDueQ,
        locationsQ,
        shiftsQ,
      ];
      if (
        taskError ||
        !Array.isArray(data) ||
        totalTasks === null ||
        completedQ.error ||
        overdueQ.error ||
        completedQ.count === null ||
        overdueQ.count === null ||
        completedQ.count + overdueQ.count > totalTasks ||
        rows.filter((r) => r.status === "done").length > completedQ.count ||
        rows.filter((r) => r.status !== "done").length > totalTasks - completedQ.count ||
        totalTasks < rows.length ||
        aggregateResults.some((result) => result.error || result.count === null) ||
        !Array.isArray(shiftsQ.data) ||
        shiftsQ.count !== shiftsQ.data.length ||
        (tempOkQ.count ?? 0) + (tempOutQ.count ?? 0) > (tempTotalQ.count ?? 0)
      ) {
        setLoadError(
          "Some dashboard data could not be loaded. Zero values are not confirmation that everything is clear.",
        );
        return;
      }
      const shifts = (shiftsQ.data ?? []) as Array<{
        start_time: string;
        end_time: string;
      }>;
      const tempOk = tempOkQ.count ?? 0;
      const tempOut = tempOutQ.count ?? 0;
      setCounts({
        checksTotal: totalTasks,
        checksDone: completedQ.count,
        checksOverdue: overdueQ.count,
        alerts: alertsQ.count ?? 0,
        incidentsHigh: incHighQ.count ?? 0,
        tempOut,
        tempOk,
        tempTotal: tempTotalQ.count ?? 0,
        trainingDue: trainingDueQ.count ?? 0,
        recipes: recipesQ.count ?? 0,
        brigade: brigadeQ.count ?? 0,
        expiring: expiringQ.count ?? 0,
        suppliers: supQ.count ?? 0,
        poOpen: poOpenQ.count ?? 0,
        locations: locationsQ.count ?? 0,
        shiftsToday: shifts.length,
        shiftStart: shifts[0]?.start_time?.slice(0, 5) ?? null,
        shiftEnd: shifts.at(-1)?.end_time?.slice(0, 5) ?? null,
      });
      setLoading(false);
    } catch {
      if (version === requestVersion.current)
        setLoadError(
          "Dashboard data is unavailable. Please retry; missing records do not mean everything is clear.",
        );
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [user, organizationId]);

  useEffect(() => {
    if (!organizationId || user?.role === "inspector") return;
    const requests = requestVersion;
    const queue = createRefreshQueue(load);
    const refresh = () => void queue.request();
    refresh();
    const filter = `organization_id=eq.${organizationId}`;
    const ch = supabase
      .channel(`dash-checks-${organizationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "checks", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "alerts", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "incidents", filter }, refresh)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "temperature_logs", filter },
        refresh,
      )
      .subscribe();
    let activeDay = operationalDate(new Date(), "Europe/London");
    const dayTimer = setInterval(() => {
      const nextDay = operationalDate(new Date(), "Europe/London");
      if (nextDay !== activeDay) {
        activeDay = nextDay;
        refresh();
      }
    }, 60000);
    return () => {
      queue.dispose();
      requests.current++;
      clearInterval(dayTimer);
      supabase.removeChannel(ch);
    };
  }, [load, organizationId, user?.role]);

  const saving = useRef(new Set<string>());
  const done = async (id: string) => {
    if (
      !organizationId ||
      !user?.locationId ||
      user.serviceStatus !== "active" ||
      user.role === "inspector" ||
      !tasks.some((task) => task.id === id && task.canComplete) ||
      saving.current.has(id)
    )
      return;
    saving.current.add(id);
    try {
      const mutation = supabase
        .from("checks")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("organization_id", organizationId)
        .eq("id", id)
        .eq("location_id", user.locationId)
        .eq("user_id", user.id)
        .eq("status", "pending")
        .is("completed_at", null);
      const { data, error } = await mutation
        .select("id,location_id,user_id,status,completed_at")
        .single();
      if (
        error ||
        !data ||
        data.id !== id ||
        data.location_id !== user.locationId ||
        data.user_id !== user.id ||
        data.status !== "completed" ||
        !data.completed_at
      )
        throw new Error("Check not saved");
      await load();
    } catch {
      setLoadError("The check could not be saved. Please try again.");
    } finally {
      saving.current.delete(id);
    }
  };

  if (!user) return null;

  const firstName = user.name.split(" ")[0];
  const dateStr = new Date().toLocaleDateString("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const visibleTasks = tasks;
  const overdue = counts.checksOverdue;
  const pending = counts.checksTotal - counts.checksDone - overdue;

  return (
    <div className="p-4 md:p-8 lg:p-10 space-y-6 md:space-y-8">
      {user.role !== "inspector" && (
        <RoleHero
          role={user.role}
          firstName={firstName}
          dateStr={dateStr}
          location={user.location}
        />
      )}
      {user.role !== "inspector" && <DashboardLaunchpad />}
      {user.role !== "inspector" && <LiveMetrics />}
      {user.role === "owner" && organizationId && <Kitchens org={organizationId} actor={user.id} />}

      {loading && user.role !== "inspector" && (
        <div role="status" className="text-sm text-muted-foreground inline-flex items-center gap-2">
          <Loader2 size={12} className="animate-spin" /> {t("common.loading") || "…"}
        </div>
      )}

      {loadError && (
        <div role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="mt-3 min-h-11 rounded-lg border px-4 font-semibold disabled:opacity-50"
          >
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && user.role !== "inspector" && (
        <div
          className="surface flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
          role="status"
        >
          <div className="min-w-0 space-y-1">
            <p>{`Showing ${tasks.length} of ${taskCount ?? "unknown"} checks created today (Europe/London). Completion covers the full visible register for today.`}</p>
            <p className="text-xs text-muted-foreground">
              Figures cover permitted records in the current organisation, across premises. Any
              evidence percentage is not a statutory food hygiene rating.
            </p>
          </div>
          <Link
            to="/app/checks"
            className="inline-flex min-h-11 items-center rounded-lg border px-4 font-semibold"
          >
            Selected kitchen checks
          </Link>
        </div>
      )}

      {!loading && !loadError && user.role === "owner" && (
        <OwnerView
          pending={pending}
          overdue={overdue}
          tasks={visibleTasks}
          done={done}
          counts={counts}
          dataAvailable={!loadError}
        />
      )}
      {!loading && !loadError && user.role === "manager" && (
        <ManagerView
          pending={pending}
          overdue={overdue}
          tasks={visibleTasks}
          done={done}
          counts={counts}
          dataAvailable={!loadError}
        />
      )}
      {!loading && !loadError && user.role === "chef" && (
        <ChefView
          pending={pending}
          overdue={overdue}
          tasks={visibleTasks}
          done={done}
          counts={counts}
          dataAvailable={!loadError}
        />
      )}
      {!loading && !loadError && user.role === "staff" && (
        <StaffView
          completed={counts.checksDone}
          overdue={counts.checksOverdue}
          tasks={visibleTasks}
          taskCount={taskCount ?? 0}
          done={done}
          dataAvailable={!loadError}
        />
      )}
      {user.role === "inspector" && <InspectorView />}
      <BusinessServicePrompt
        services={["taxnuvia", "omni-intelligence", "insure360"]}
        title="Grow and protect your business"
      />
    </div>
  );
}

type DashboardShortcut = {
  label: string;
  description: string;
  to: string;
  nav: NavKey;
};

const dashboardShortcuts: Record<Exclude<Role, "inspector">, DashboardShortcut[]> = {
  owner: [
    {
      label: "Purchasing",
      description: "Review orders and deliveries",
      to: "/app/purchasing",
      nav: "purchasing",
    },
    {
      label: "Plans & billing",
      description: "Review subscription",
      to: "/app/billing",
      nav: "billing",
    },
    {
      label: "Suppliers",
      description: "Review suppliers and evidence",
      to: "/app/suppliers",
      nav: "suppliers",
    },
    {
      label: "Today's operations",
      description: "Review the shift",
      to: "/app/today",
      nav: "checks",
    },
    {
      label: "Inspection evidence",
      description: "Review records",
      to: "/app/inspection",
      nav: "audit",
    },
    {
      label: "Organisation & team",
      description: "Manage premises and people",
      to: "/app/organisation",
      nav: "settings",
    },
  ],
  manager: [
    {
      label: "Purchasing",
      description: "Review orders and deliveries",
      to: "/app/purchasing",
      nav: "purchasing",
    },
    {
      label: "Today's shift",
      description: "Prioritise the work",
      to: "/app/today",
      nav: "checks",
    },
    {
      label: "Corrective actions",
      description: "Review exceptions",
      to: "/app/control-centre",
      nav: "control",
    },
    {
      label: "Quick log",
      description: "Capture a record",
      to: "/app/quick-log",
      nav: "checks",
    },
  ],
  chef: [
    {
      label: "Temperatures",
      description: "Review readings",
      to: "/app/temperature",
      nav: "temperature",
    },
    {
      label: "Allergens & PPDS",
      description: "Review recipe evidence",
      to: "/app/ppds",
      nav: "labels",
    },
    {
      label: "Quick log",
      description: "Capture a record",
      to: "/app/quick-log",
      nav: "checks",
    },
  ],
  staff: [
    {
      label: "Today's shift",
      description: "Find your next task",
      to: "/app/today",
      nav: "checks",
    },
    {
      label: "Quick log",
      description: "Capture a record",
      to: "/app/quick-log",
      nav: "checks",
    },
    {
      label: "Daily checks",
      description: "Review routine work",
      to: "/app/checks",
      nav: "checks",
    },
  ],
};

function DashboardLaunchpad() {
  const { user } = useAuth();
  if (!user || user.role === "inspector") return null;
  const items = (dashboardShortcuts[user.role] ?? []).filter(
    (item) =>
      canAccess(user.role, item.nav, user.inspectorScopes) &&
      (item.nav !== "purchasing" ||
        actionAllowed(user.role, "purchasing.approvePO", user.actionPermissions) ||
        actionAllowed(user.role, "purchasing.receive", user.actionPermissions)),
  );
  if (!items.length) return null;

  return (
    <section aria-label="Start your work" className="space-y-2">
      <h2 className="text-sm font-bold">Start your work</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {items.map((item) => (
          <Link
            key={item.to}
            to={item.to as never}
            className="surface flex min-h-16 items-center justify-between gap-3 p-3 hover:border-primary focus-visible:outline focus-visible:outline-2"
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold">{item.label}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{item.description}</span>
            </span>
            <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Role hero band ---------------- */
function RoleHero({
  role,
  firstName,
  dateStr,
  location,
}: {
  role: string;
  firstName: string;
  dateStr: string;
  location: string;
}) {
  const { t } = useI18n();
  const theme = {
    owner: {
      bg: "bg-[#151515] text-white",
      accent: "text-[#ffb7be]",
      icon: DollarSign,
      eye: "dash.owner.hero.eye",
      ti: "dash.owner.hero.t",
      bo: "dash.owner.hero.b",
    },
    manager: {
      bg: "bg-[#151515] text-white",
      accent: "text-[#ffb7be]",
      icon: ClipboardList,
      eye: "dash.manager.hero.eye",
      ti: "dash.manager.hero.t",
      bo: "dash.manager.hero.b",
    },
    chef: {
      bg: "bg-[#151515] text-white",
      accent: "text-[#ffb7be]",
      icon: ChefHat,
      eye: "dash.chef.hero.eye",
      ti: "dash.chef.hero.t",
      bo: "dash.chef.hero.b",
    },
    staff: {
      bg: "bg-[#151515] text-white",
      accent: "text-[#ffb7be]",
      icon: BookOpen,
      eye: "dash.staff.hero.eye",
      ti: "dash.staff.hero.t",
      bo: "dash.staff.hero.b",
    },
    inspector: {
      bg: "bg-[#151515] text-white",
      accent: "text-[#ffb7be]",
      icon: Gavel,
      eye: "inspector.eyebrow",
      ti: "inspector.title",
      bo: "inspector.body",
    },
  }[role as "owner" | "manager" | "chef" | "staff" | "inspector"];
  const Icon = theme.icon;
  return (
    <div className={`rounded-3xl overflow-hidden ${theme.bg} shadow-sm`}>
      <div className="p-5 md:p-8 flex items-start gap-4 md:gap-6">
        <div className="hidden sm:grid h-12 w-12 md:h-14 md:w-14 place-items-center rounded-2xl bg-white/10 backdrop-blur">
          <Icon size={26} />
        </div>
        <div className="min-w-0 flex-1">
          <div
            className={`text-[10px] md:text-xs font-black uppercase tracking-[0.18em] ${theme.accent}`}
          >
            {t(theme.eye)}
          </div>
          <h1 className="mt-1.5 text-3xl font-bold tracking-tight md:text-4xl leading-tight">
            {t("dash.hello.role")}, {firstName}
          </h1>
          <p className="mt-1.5 text-sm md:text-base opacity-85 max-w-2xl">{t(theme.bo)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] md:text-xs uppercase tracking-wider opacity-70">
            <span>{location}</span>
            <span>·</span>
            <span>{dateStr}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Owner ---------------- */
function OwnerView({
  pending,
  overdue,
  tasks,
  done,
  counts,
  dataAvailable,
}: {
  pending: number;
  overdue: number;
  tasks: Task[];
  done: (id: string) => void;
  counts: DashCounts;
  dataAvailable: boolean;
}) {
  const { t } = useI18n();
  const complianceScore = dataAvailable ? evidenceScore(counts) : null;
  return (
    <>
      <MetricRow
        items={[
          {
            l: "Recorded evidence summary",
            v: complianceScore === null ? "—" : `${complianceScore}%`,
            icon: ShieldCheck,
          },
          {
            l: t("owner.locations"),
            v: dataAvailable ? counts.locations : "—",
            icon: MapPin,
          },
          {
            l: "Unread alerts",
            v: dataAvailable ? counts.alerts : "—",
            icon: AlertTriangle,
          },
          {
            l: "Open purchase orders",
            v: dataAvailable ? counts.poOpen : "—",
            icon: DollarSign,
          },
          {
            l: "Incomplete training records",
            v: dataAvailable ? counts.trainingDue : "—",
            icon: Users,
          },
        ]}
      />

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 surface p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-xl">Workspace overview</h2>
            <span className="text-xs text-muted-foreground">Today’s recorded evidence</span>
          </div>
          <div className="divide-y divide-border">
            <div className="py-3 flex items-center gap-4">
              <div className="h-9 w-9 rounded-lg bg-secondary grid place-items-center text-primary shrink-0">
                <MapPin size={16} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate">All active premises</div>
                <div className="text-xs text-muted-foreground">
                  {dataAvailable
                    ? `${counts.locations} active premises · ${counts.suppliers} suppliers · ${counts.recipes} recipes`
                    : "Dashboard counts unavailable"}
                </div>
              </div>
              <div className="text-right">
                <div
                  className={`font-display text-2xl ${
                    complianceScore === null
                      ? "text-muted-foreground"
                      : complianceScore >= 95
                        ? "text-success"
                        : complianceScore >= 90
                          ? "text-foreground"
                          : "text-warning-foreground"
                  }`}
                >
                  {complianceScore === null ? "Not enough data" : `${complianceScore}%`}
                </div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-widest">
                  {dataAvailable ? counts.alerts : "—"} {t("owner.alerts")}
                </div>
              </div>
            </div>
          </div>
        </div>

        <ReadinessCard />
      </div>

      <TasksAndActions tasks={tasks} done={done} pending={pending} overdue={overdue} />
    </>
  );
}

/* ---------------- Manager ---------------- */
function ManagerView({
  pending,
  overdue,
  tasks,
  done,
  counts,
  dataAvailable,
}: {
  pending: number;
  overdue: number;
  tasks: Task[];
  done: (id: string) => void;
  counts: DashCounts;
  dataAvailable: boolean;
}) {
  const { t } = useI18n();
  const score = dataAvailable ? evidenceScore(counts) : null;
  const shiftSummary = !dataAvailable
    ? "Today's rota is temporarily unavailable."
    : counts.shiftsToday
      ? `${counts.shiftsToday} scheduled · ${counts.shiftStart ?? "—"}–${counts.shiftEnd ?? "—"}`
      : "No shifts are scheduled today.";
  return (
    <>
      {/* Live shift strip — unique to manager */}
      <div className="rounded-2xl border border-[color:var(--color-alert-red)]/30 bg-[color:var(--color-alert-red)]/5 p-4 md:p-5 flex items-center gap-4">
        <span className="relative flex h-3 w-3 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[color:var(--color-alert-red)] opacity-60"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-[color:var(--color-alert-red)]"></span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-[color:var(--color-alert-red)]">
            {t("dash.manager.shift")}
          </div>
          <div className="text-sm font-semibold truncate">{shiftSummary}</div>
        </div>
      </div>
      <MetricRow
        items={[
          {
            l: "Recorded evidence summary",
            v: score === null ? "—" : `${score}%`,
            icon: ShieldCheck,
          },
          {
            l: t("dash.metric.pending"),
            v: dataAvailable ? pending : "—",
            icon: Clock,
          },
          {
            l: t("dash.metric.overdue"),
            v: dataAvailable ? overdue : "—",
            icon: AlertTriangle,
          },
          {
            l: "Unread alerts",
            v: dataAvailable ? counts.alerts : "—",
            icon: AlertTriangle,
          },
          {
            l: t("dash.metric.failed"),
            v: dataAvailable ? counts.tempOut : "—",
            icon: Thermometer,
          },
          {
            l: "Incomplete training records",
            v: dataAvailable ? counts.trainingDue : "—",
            icon: Users,
          },
        ]}
      />
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TasksCard tasks={tasks} done={done} />
        </div>
        <div className="space-y-6">
          <ReadinessCard />
          <ActionsCard />
        </div>
      </div>
    </>
  );
}

/* ---------------- Chef ---------------- */
function ChefView({
  tasks,
  done,
  counts,
  dataAvailable,
}: {
  pending: number;
  overdue: number;
  tasks: Task[];
  done: (id: string) => void;
  counts: DashCounts;
  dataAvailable: boolean;
}) {
  const { t } = useI18n();
  const kitchen = [
    {
      l: t("chef.temps"),
      v: dataAvailable ? `${counts.tempOk}/${counts.tempTotal || 0}` : "—",
      to: "/app/temperature",
      icon: Thermometer,
    },
    {
      l: "Temperature exceptions",
      v: dataAvailable ? String(counts.tempOut) : "—",
      to: "/app/temperature",
      icon: ShieldCheck,
    },
    {
      l: t("chef.recipes"),
      v: dataAvailable ? String(counts.recipes) : "—",
      to: "/app/recipes",
      icon: Wheat,
    },
    {
      l: t("chef.brigade"),
      v: dataAvailable ? String(counts.brigade) : "—",
      to: "/app/training",
      icon: ChefHat,
    },
  ];
  const lineSummary = !dataAvailable
    ? "Kitchen status is temporarily unavailable."
    : counts.tempTotal === 0
      ? "No temperature readings have been recorded today."
      : counts.tempOut > 0
        ? `${counts.tempOut} temperature reading${counts.tempOut === 1 ? " needs" : "s need"} attention.`
        : counts.tempOk === counts.tempTotal
          ? `All ${counts.tempTotal} recorded temperature readings are in range.`
          : "Some temperature readings have an unclassified status. Review the register.";
  return (
    <>
      {/* Kitchen line status */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-4 md:p-5 flex items-center gap-4">
        <span className="h-10 w-10 shrink-0 rounded-xl bg-emerald-600 text-white grid place-items-center">
          <Thermometer size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-emerald-700">
            {t("dash.chef.line")}
          </div>
          <div className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
            {lineSummary}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kitchen.map((k) => (
          <Link
            key={k.l}
            to={k.to as never}
            className="surface p-4 md:p-5 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <span className="h-10 w-10 rounded-xl bg-emerald-600/10 text-emerald-700 grid place-items-center">
                <k.icon size={18} />
              </span>
              <ArrowRight
                size={14}
                className="text-muted-foreground opacity-0 group-hover:opacity-100 transition"
              />
            </div>
            <div className="mt-3 text-xs text-muted-foreground">{k.l}</div>
            <div className="font-display text-2xl md:text-3xl">{k.v}</div>
          </Link>
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <TasksCard tasks={tasks} done={done} />
        </div>
        <ActionsCard />
      </div>
    </>
  );
}

/* ---------------- Staff (focus view) ---------------- */
function StaffView({
  completed,
  overdue,
  tasks,
  taskCount,
  done,
  dataAvailable,
}: {
  tasks: Task[];
  taskCount: number;
  completed: number;
  overdue: number;
  done: (id: string) => void;
  dataAvailable: boolean;
}) {
  const { t } = useI18n();
  const total = taskCount;
  const pending = total - completed;
  const pct = total > 0 ? Math.round((completed / total) * 100) : null;
  return (
    <>
      {/* Big progress card — staff feels different from manager/owner */}
      <div className="rounded-2xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white p-5 md:p-7">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-xs font-black uppercase tracking-widest text-sky-100">
            {t("dash.staff.progress")}
          </div>
          <div className="font-display text-4xl md:text-5xl">{pct === null ? "—" : `${pct}%`}</div>
        </div>
        <div className="mt-3 h-2.5 rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-500"
            style={{ width: `${pct ?? 0}%` }}
          />
        </div>
        <div className="mt-3 flex items-center gap-4 text-xs md:text-sm text-sky-50">
          <span>
            {completed}/{total} {t("dash.completed").toLowerCase()}
          </span>
          {pending > 0 && (
            <span>
              · {pending} {t("dash.pending").toLowerCase()}
            </span>
          )}
          {overdue > 0 && (
            <span className="font-bold">
              · {overdue} {t("dash.overdue").toLowerCase()}
            </span>
          )}
        </div>
      </div>
      {!dataAvailable ? (
        <div className="surface p-6 md:p-8 text-center">
          <AlertTriangle size={36} className="mx-auto text-destructive" />
          <div className="mt-3 font-display text-xl">Tasks are temporarily unavailable</div>
          <p className="mt-1 text-sm text-muted-foreground">
            Do not assume the shift is complete. Refresh when the connection is restored.
          </p>
        </div>
      ) : total === 0 ? (
        <div className="surface p-6 md:p-8 text-center">
          <Clock size={36} className="mx-auto text-muted-foreground" />
          <div className="mt-3 font-display text-xl">No tasks assigned yet</div>
          <p className="mt-1 text-sm text-muted-foreground">
            Check the daily routines or ask the shift manager before treating the shift as complete.
          </p>
        </div>
      ) : total === completed && taskCount === total ? (
        <div className="surface p-6 md:p-8 text-center">
          <CheckCircle2 size={40} className="mx-auto text-success" />
          <div className="mt-3 font-display text-xl">{t("dash.staff.allDone")}</div>
        </div>
      ) : (
        <>
          {taskCount > tasks.length && (
            <p className="text-sm text-muted-foreground">
              The list shows the first 20 records. Review remaining checks at each assigned kitchen.
            </p>
          )}
          <TasksCard tasks={tasks} done={done} big />
        </>
      )}
      <Link
        to="/app/training"
        className="surface p-5 md:p-6 flex items-center gap-4 hover:shadow-md transition"
      >
        <span className="h-11 w-11 rounded-xl bg-primary text-primary-foreground grid place-items-center shrink-0">
          <BookOpen size={20} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="font-display text-lg truncate">{t("staff.training.t")}</div>
          <div className="text-sm text-muted-foreground truncate">{t("staff.training.b")}</div>
        </div>
        <ArrowRight size={18} className="text-muted-foreground shrink-0" />
      </Link>
    </>
  );
}

/* ---------------- Inspector ---------------- */
function InspectorView() {
  const { t } = useI18n();
  return (
    <div className="surface p-8 md:p-10 max-w-2xl">
      <div className="flex items-start gap-4">
        <span className="h-12 w-12 rounded-xl bg-primary text-primary-foreground grid place-items-center shrink-0">
          <Gavel size={22} />
        </span>
        <div>
          <h2 className="font-display text-2xl">{t("inspector.title")}</h2>
          <p className="text-muted-foreground mt-2">{t("inspector.body")}</p>
          <Link
            to="/app/inspection"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-bold hover:brightness-110 transition"
          >
            {t("dash.readiness.cta")} <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Shared building blocks ---------------- */

function MetricRow({
  items,
}: {
  items: Array<{
    l: string;
    v: string | number;
    hint?: string;
    icon: typeof ShieldCheck;
  }>;
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {items.map((m) => (
        <div key={m.l} className="surface p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">{m.l}</div>
            <m.icon size={14} className="text-muted-foreground/60" />
          </div>
          <div className="mt-2 font-display text-3xl">{m.v}</div>
          {m.hint && (
            <div className="text-[10px] mt-1 text-success flex items-center gap-1">
              <TrendingUp size={10} /> {m.hint}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function TasksAndActions({
  tasks,
  done,
  pending,
  overdue,
}: {
  tasks: Task[];
  done: (id: string) => void;
  pending: number;
  overdue: number;
}) {
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2">
        <TasksCard tasks={tasks} done={done} />
      </div>
      <ActionsCard />
    </div>
  );
}

function TasksCard({
  tasks,
  done,
  big,
}: {
  tasks: Task[];
  done: (id: string) => void;
  big?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="surface p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl">{t("dash.today")}</h2>
        <Link
          to="/app/checks"
          className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
        >
          {t("dash.allTasks")} →
        </Link>
      </div>
      <div className="mt-4 divide-y divide-border">
        {tasks.map((task) => (
          <div
            key={task.id}
            className={`${big ? "py-4" : "py-3"} flex flex-wrap sm:flex-nowrap items-center gap-3`}
          >
            <StatusPill status={task.status} />
            <div className="flex-1 min-w-0">
              <div
                className={`${big ? "text-base" : "text-sm"} font-medium ${task.status === "done" ? "line-through text-muted-foreground" : ""}`}
              >
                {task.title}
              </div>
              <div className="text-xs text-muted-foreground uppercase tracking-wider">
                {task.kind} · {task.who} · {task.time}
              </div>
            </div>
            {task.status !== "done" && !task.canComplete ? (
              <span className="text-xs">Recorder review required at the assigned premises</span>
            ) : task.status !== "done" ? (
              <button
                onClick={() => done(task.id)}
                className="min-h-11 shrink-0 text-sm font-semibold px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:brightness-110"
              >
                {t("dash.complete")}
              </button>
            ) : (
              <span className="text-xs text-success inline-flex items-center gap-1">
                <CheckCircle2 size={14} /> {t("dash.completed")}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ActionsCard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [items, setItems] = useState<LiveAction[]>([]);
  const [loading, setLoading] = useState(true);

  const [failed, setFailed] = useState(false);
  const requestVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setItems([]);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const { data, error } = await supabase
        .from("alerts")
        .select("id, title, kind, severity, created_at")
        .eq("organization_id", organizationId)
        .is("read_at", null)
        .order("created_at", { ascending: false })
        .limit(5);
      if (version !== requestVersion.current) return;
      if (error || !Array.isArray(data)) throw new Error("Alerts unavailable");
      setFailed(false);
      setItems(
        (data ?? []).map((r: any) => ({
          id: r.id,
          title: r.title,
          source: r.kind || "system",
          severity: (["high", "medium", "low"].includes(r.severity)
            ? r.severity
            : "medium") as LiveAction["severity"],
          created_at: r.created_at,
        })),
      );
    } catch {
      if (version === requestVersion.current) {
        setFailed(true);
        setItems([]);
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    const requests = requestVersion;
    const queue = createRefreshQueue(load);
    const refresh = () => void queue.request();
    refresh();
    const ch = supabase
      .channel(`dash-alerts-${organizationId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "alerts",
          filter: `organization_id=eq.${organizationId}`,
        },
        refresh,
      )
      .subscribe();
    return () => {
      queue.dispose();
      requests.current++;
      supabase.removeChannel(ch);
    };
  }, [load, organizationId]);

  const rel = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "now";
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d`;
  };

  return (
    <div className="surface p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl">{t("dash.actions")}</h2>
        <Link
          to="/app/alerts"
          className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
        >
          {t("dash.allTasks")} →
        </Link>
      </div>
      <div className="mt-3 space-y-2">
        {failed && (
          <div role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm">
            <p>Alerts could not be loaded. Check the source records.</p>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="mt-2 min-h-11 rounded-lg border px-4 font-semibold disabled:opacity-50"
            >
              Try again
            </button>
          </div>
        )}
        {loading && (
          <div role="status" className="text-sm text-muted-foreground">
            {t("common.loading")}
          </div>
        )}
        {!loading && !failed && items.length === 0 && (
          <div className="text-xs text-muted-foreground py-6 text-center inline-flex items-center gap-2 w-full justify-center">
            <CheckCircle2 size={14} className="text-success" />
            {"No open alerts"}
          </div>
        )}
        {items.map((a) => (
          <Link
            key={a.id}
            to="/app/alerts"
            className="flex items-start gap-3 p-3 rounded-lg bg-secondary/60 hover:bg-secondary transition"
          >
            <SeverityBadge sev={a.severity} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{a.title}</div>
              <div className="text-xs text-muted-foreground truncate">
                {a.source} · {rel(a.created_at)}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ReadinessCard() {
  const { t } = useI18n();
  return (
    <div className="surface p-6 bg-primary text-primary-foreground border-primary">
      <div className="flex items-start gap-3">
        <ShieldCheck size={20} className="mt-0.5" />
        <div>
          <h3 className="font-display text-lg">{t("dash.readiness")}</h3>
          <p className="text-sm opacity-85 mt-1">{t("dash.readiness.body")}</p>
          <Link
            to="/app/inspection"
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium bg-accent text-accent-foreground rounded-full px-3.5 py-1.5"
          >
            {t("dash.readiness.cta")} <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: Task["status"] }) {
  if (status === "done")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-success">
        <CheckCircle2 size={14} />
      </span>
    );
  if (status === "overdue")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-destructive">
        <AlertTriangle size={14} />
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Clock size={14} />
    </span>
  );
}

function SeverityBadge({ sev }: { sev: "high" | "medium" | "low" }) {
  const { t } = useI18n();
  const map = {
    high: {
      c: "bg-destructive/10 text-destructive",
      l: t("dash.severity.high"),
    },
    medium: {
      c: "bg-warning/15 text-warning-foreground border border-warning/40",
      l: t("dash.severity.medium"),
    },
    low: { c: "bg-secondary text-foreground", l: t("dash.severity.low") },
  } as const;
  const { c, l } = map[sev];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${c}`}
    >
      {l}
    </span>
  );
}
