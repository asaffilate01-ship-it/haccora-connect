import { operationalDay } from "@/lib/operational-day";
import { useAuth } from "@/lib/auth";
import { createRefreshQueue } from "@/lib/refresh-queue";
import { ActionButton } from "./portfolio-ui";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { AlertOctagon, Thermometer, Bell, ClipboardCheck, Loader2 } from "lucide-react";
import { Link } from "@tanstack/react-router";

type Counts = {
  incidents: number;
  incidentsHigh: number;
  temp: number;
  tempAlert: number;
  alerts: number;
  checksDone: number;
};

export function LiveMetrics() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const [c, setC] = useState<Counts | null>(null);
  const [error, setError] = useState("");
  const t = (_legacy: string, english: string) => english;

  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    setC(null);
    if (!organizationId) {
      setError("Live metrics are unavailable. Select a workspace first.");
      return;
    }
    let mounted = true;
    let version = 0;
    const load = async () => {
      const current = ++version;
      try {
        const now = new Date();
        const day = operationalDay(now, "Europe/London");
        const [inc, incH, temp, tempA, alerts, checks] = await Promise.all([
          supabase
            .from("incidents")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organizationId)
            .neq("status", "closed"),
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
            .gte("logged_at", new Date(now.getTime() - 86400000).toISOString())
            .lte("logged_at", now.toISOString()),
          supabase
            .from("temperature_logs")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organizationId)
            .in("status", ["out_of_range", "alert"])
            .gte("logged_at", new Date(now.getTime() - 7 * 86400000).toISOString())
            .lte("logged_at", now.toISOString()),
          supabase
            .from("alerts")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organizationId)
            .is("read_at", null),
          supabase
            .from("checks")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", organizationId)
            .eq("status", "completed")
            .gte("completed_at", day.start)
            .lt("completed_at", day.end),
        ]);
        if (!mounted || current !== version) return;
        if (
          [inc, incH, temp, tempA, alerts, checks].some(
            (result) => result.error || result.count === null,
          )
        ) {
          setError(
            "Live metrics are unavailable. No incident, temperature, alert or check has been assumed clear.",
          );
          return;
        }
        setError("");
        setC({
          incidents: inc.count ?? 0,
          incidentsHigh: incH.count ?? 0,
          temp: temp.count ?? 0,
          tempAlert: tempA.count ?? 0,
          alerts: alerts.count ?? 0,
          checksDone: checks.count ?? 0,
        });
      } catch {
        if (mounted && current === version)
          setError("Live metrics are unavailable. Missing data does not mean everything is clear.");
      }
    };
    const queue = createRefreshQueue(load);
    const refresh = () => void queue.request();
    refresh();
    const iv = setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine) refresh();
    }, 30000);
    const filter = `organization_id=eq.${organizationId}`;
    const ch = supabase
      .channel(`live-metrics-${organizationId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "incidents", filter }, refresh)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "temperature_logs", filter },
        refresh,
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "alerts", filter }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "checks", filter }, refresh)
      .subscribe();
    return () => {
      mounted = false;
      queue.dispose();
      clearInterval(iv);
      supabase.removeChannel(ch);
    };
  }, [organizationId, refreshKey]);

  if (error)
    return (
      <div role="alert" className="surface flex items-start gap-2 p-5 text-sm text-destructive">
        <AlertOctagon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div>
          <p>{error}</p>
          <ActionButton
            type="button"
            tone="secondary"
            density="comfortable"
            className="mt-3"
            onClick={() => {
              setError("");
              setC(null);
              setRefreshKey((key) => key + 1);
            }}
          >
            Try again
          </ActionButton>
        </div>
      </div>
    );

  if (!c)
    return (
      <div
        role="status"
        className="surface p-5 flex items-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2 size={14} className="animate-spin" /> {"Loading live data…"}
      </div>
    );

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <Tile
        to="/app/incidents"
        icon={<AlertOctagon size={16} />}
        label={"Open incidents"}
        value={c.incidents}
        accent={c.incidentsHigh > 0 ? "danger" : "neutral"}
        hint={
          c.incidentsHigh > 0 ? t(`${c.incidentsHigh} hoch`, `${c.incidentsHigh} high`) : undefined
        }
      />
      <Tile
        to="/app/temperature"
        icon={<Thermometer size={16} />}
        label={"Temp readings 24h"}
        value={c.temp}
        accent={c.tempAlert > 0 ? "warn" : "neutral"}
        hint={
          c.tempAlert > 0
            ? t(`${c.tempAlert} außer Toleranz · 7 Tage`, `${c.tempAlert} out of range · 7 days`)
            : undefined
        }
      />
      <Tile
        to="/app/alerts"
        icon={<Bell size={16} />}
        label={"Unread alerts"}
        value={c.alerts}
        accent={c.alerts > 0 ? "warn" : "neutral"}
      />
      <Tile
        to="/app/checks"
        icon={<ClipboardCheck size={16} />}
        label={"Completed checks today"}
        value={c.checksDone}
        accent="ok"
      />
    </div>
  );
}

function Tile({
  to,
  icon,
  label,
  value,
  accent,
  hint,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
  value: number;
  accent: "danger" | "warn" | "ok" | "neutral";
  hint?: string;
}) {
  const color =
    accent === "danger"
      ? "text-[color:var(--color-alert-red)]"
      : accent === "warn"
        ? "text-amber-600"
        : accent === "ok"
          ? "text-success"
          : "text-foreground";
  return (
    <Link to={to} className="surface p-4 hover:shadow-lg transition group">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {icon}
          {label}
        </span>
      </div>
      <div className={`font-display text-3xl mt-1 ${color}`}>{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-0.5">{hint}</div>}
    </Link>
  );
}
