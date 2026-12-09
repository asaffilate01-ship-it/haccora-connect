import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef } from "react";
import { readEvidencePages } from "@/lib/evidence-pages";
import { useAuth } from "@/lib/auth";
import { GovernedReviewCard } from "@/components/GovernedReviewCard";
import { can } from "@/lib/permissions";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  AlertOctagon,
  PlusCircle,
  ShieldAlert,
  User,
  Clock,
  CheckCircle2,
  Loader2,
} from "lucide-react";

export const Route = createFileRoute("/app/incidents")({
  component: IncidentsPage,
});

type Severity = "low" | "medium" | "high" | "critical";
type Status = "open" | "investigating" | "closed";
type Kind =
  "injury" | "illness" | "contamination" | "pest" | "equipment" | "customer" | "food_safety";

interface Row {
  id: string;
  kind: string;
  severity: string;
  status: string;
  location_id: string | null;
  title: string;
  description: string | null;
  root_cause: string | null;
  occurred_at: string;
  closed_at: string | null;
  user_id: string;
}

const CAT_META: Record<Kind, { label: string }> = {
  injury: { label: "Injury" },
  illness: { label: "Illness" },
  contamination: { label: "Contamination" },
  pest: { label: "Pest sighting" },
  equipment: { label: "Equipment failure" },
  customer: { label: "Customer complaint" },
  food_safety: { label: "Food safety" },
};

function IncidentsPage() {
  const { user } = useAuth();
  if (!user?.organizationId || user.serviceStatus !== "active") return null;
  return (
    <IncidentWorkspace key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />
  );
}

const pageSize = 25;

function isUrgent(row: Row) {
  return row.severity === "high" || row.severity === "critical";
}

function IncidentWorkspace() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const canReport = Boolean(
    user && locationId && can(user.role, "incidents.report", user.actionPermissions),
  );
  const canClose = Boolean(
    user && locationId && can(user.role, "incidents.close", user.actionPermissions),
  );
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("food_safety");
  const [sev, setSev] = useState<Severity>("medium");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [filter, setFilter] = useState<"all" | "open" | "urgent">("open");
  const [limit, setLimit] = useState(pageSize);
  const generation = useRef(0);
  const writing = useRef(false);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setItems([]);
    setLoading(true);
    setLoadError(false);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const rows = await readEvidencePages<Row>(
        (from, to) => {
          const query = supabase
            .from("incidents")
            .select(
              "id,kind,severity,status,title,description,root_cause,occurred_at,closed_at,user_id,location_id",
              { count: "exact" },
            )
            .eq("organization_id", organizationId);
          return (locationId ? query.eq("location_id", locationId) : query)
            .order("occurred_at", { ascending: false })
            .order("id")
            .range(from, to);
        },
        (row) => row.id,
        () => request === generation.current,
      );
      if (request === generation.current) setItems(rows);
    } catch {
      if (request === generation.current) setLoadError(true);
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [organizationId, locationId]);

  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const submit = async () => {
    if (!user || !organizationId || !locationId || !canReport || writing.current) return;
    if (loading || loadError || title.trim().length < 3) return;
    writing.current = true;
    setBusy(true);
    setErr(null);
    const request = generation.current;
    try {
      const { data, error } = await supabase
        .from("incidents")
        .insert({
          user_id: user.id,
          organization_id: organizationId,
          location_id: locationId,
          kind,
          severity: sev,
          status: "open",
          title: title.trim(),
          description: desc.trim() || null,
          occurred_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (request !== generation.current) return;
      if (error || !data?.id) throw new Error("Not confirmed");
      setTitle("");
      setDesc("");
      setOpen(false);
      await load();
    } catch {
      if (request === generation.current) {
        setErr("The incident could not be confirmed. Refresh the register before retrying.");
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  const close = async (id: string) => {
    if (!organizationId || !locationId || !canClose || writing.current) return;
    if (loading || loadError || !items.some((item) => item.id === id && item.status !== "closed")) {
      return;
    }
    if (!window.confirm("Confirm that follow-up and corrective action have been reviewed?")) return;
    writing.current = true;
    setBusy(true);
    setErr(null);
    const request = generation.current;
    try {
      const { data, error } = await supabase
        .from("incidents")
        .update({ status: "closed", closed_at: new Date().toISOString() })
        .eq("id", id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .neq("status", "closed")
        .select("id")
        .single();
      if (request !== generation.current) return;
      if (error || data?.id !== id) throw new Error("Not confirmed");
      await load();
    } catch {
      if (request === generation.current) {
        setErr("Closure could not be confirmed. Refresh the register before retrying.");
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  const available = !loading && !loadError;
  const openItems = items.filter((item) => item.status !== "closed");
  const urgentItems = openItems.filter(isUrgent);
  const selected = filter === "urgent" ? urgentItems : filter === "open" ? openItems : items;
  const ordered = [
    ...selected.filter((item) => item.status !== "closed" && isUrgent(item)),
    ...selected.filter((item) => item.status === "closed" || !isUrgent(item)),
  ];
  const visible = available ? ordered.slice(0, limit) : [];
  const kpis = {
    open: available ? openItems.length : null,
    high: available ? urgentItems.length : null,
    total: available ? items.length : null,
  };

  return (
    <div className="mx-auto max-w-[100rem] space-y-5 p-4 sm:p-6 xl:p-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="eyebrow">{"Safety & reporting"}</div>
          <h1 className="mt-1 text-3xl md:text-4xl">{"Incidents & accidents"}</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            {
              "Record food-safety incidents, accidents and follow-up evidence. Escalate reportable events through your RIDDOR and local-authority process."
            }
          </p>
        </div>
        {canReport && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            disabled={busy || !available}
            className="btn-alert-solid min-h-11 text-sm"
          >
            <PlusCircle size={16} className="inline mr-1.5" />
            {"New incident"}
          </button>
        )}
      </div>

      <GovernedReviewCard entry="incident" />

      <p className="text-sm text-muted-foreground">
        {user?.organizationName ?? "Current organisation"} ·{" "}
        {locationId ? user?.location : "All granted premises (read-only)"}
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label={"Open"} value={kpis.open} tone="warn" />
        <Kpi label="Open high / critical" value={kpis.high} tone="danger" />
        <Kpi label="Total visible" value={kpis.total} tone="neutral" />
      </div>

      {loadError && (
        <div role="alert" className="surface space-y-2 p-4 text-sm">
          <p>Incident evidence is unavailable. Counts and records cannot be verified.</p>
          <button type="button" className="btn-secondary min-h-11" onClick={() => void load()}>
            Retry loading
          </button>
        </div>
      )}

      {err && (
        <div
          role="alert"
          className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {err}
        </div>
      )}

      {open && canReport && available && (
        <div className="surface grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
          <select
            aria-label="Incident category"
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          >
            {(Object.keys(CAT_META) as Kind[]).map((c) => (
              <option key={c} value={c}>
                {CAT_META[c].label}
              </option>
            ))}
          </select>
          <input
            aria-label="Incident title"
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={"What happened?"}
            className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm lg:col-span-2"
          />
          <select
            aria-label="Incident severity"
            value={sev}
            onChange={(e) => setSev(e.target.value as Severity)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          >
            <option value="low">{"Low"}</option>
            <option value="medium">{"Medium"}</option>
            <option value="high">{"High"}</option>
            <option value="critical">Critical</option>
          </select>
          <textarea
            aria-label="Incident description"
            maxLength={2000}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder={"Description (optional)"}
            className="min-h-24 rounded-lg border border-border bg-card px-3 py-2 text-sm sm:col-span-2 lg:col-span-4"
          />
          <button
            onClick={submit}
            disabled={busy || title.trim().length < 3}
            className="btn-alert-solid inline-flex min-h-11 items-center justify-center gap-2 text-sm sm:col-span-2 lg:col-span-4"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {"Report"}
          </button>
        </div>
      )}

      {available && (
        <div className="flex flex-wrap items-center gap-2">
          {(["all", "open", "urgent"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setLimit(pageSize);
              }}
              className="btn-secondary min-h-11 px-3 text-sm aria-pressed:border-primary"
            >
              {value === "all" ? "All" : value === "open" ? "Open" : "High / critical"}
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="btn-secondary ml-auto min-h-11 px-3 text-sm"
          >
            Refresh
          </button>
          <p role="status" className="w-full text-xs text-muted-foreground">
            Showing {visible.length} of {selected.length} matching visible records.
          </p>
        </div>
      )}
      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : loadError ? null : visible.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No visible incidents match this filter.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((i) => (
              <li key={i.id} className="flex flex-wrap items-start gap-3 p-4 sm:gap-4 sm:p-5">
                <span
                  className={`h-10 w-10 rounded-xl grid place-items-center shrink-0 ${
                    isUrgent(i)
                      ? "bg-[color:var(--color-alert-red)]/15 text-[color:var(--color-alert-red)]"
                      : i.severity === "medium"
                        ? "bg-amber-500/15 text-amber-700"
                        : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {isUrgent(i) ? <ShieldAlert size={18} /> : <AlertOctagon size={18} />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                      {CAT_META[i.kind as Kind]?.label ?? i.kind}
                    </span>
                    <StatusChip status={i.status} />
                    <span className="text-xs capitalize text-muted-foreground">{i.severity}</span>
                  </div>
                  <div className="font-display mt-0.5 break-words text-lg">{i.title}</div>
                  {i.description && (
                    <div className="mt-1 break-words text-sm text-muted-foreground">
                      {i.description}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <User size={11} />
                      {i.user_id === user?.id ? user?.name.split(" ")[0] : "—"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      {new Date(i.occurred_at).toLocaleString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                    </span>
                  </div>
                  {i.root_cause && (
                    <div className="mt-2 text-xs bg-secondary/60 rounded-lg px-3 py-2">
                      <span className="font-bold">{"Root cause"}: </span>
                      {i.root_cause}
                    </div>
                  )}
                </div>
                {i.status !== "closed" && canClose && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void close(i.id)}
                    className="min-h-11 shrink-0 rounded-full bg-success px-3 text-xs font-semibold text-success-foreground hover:brightness-110"
                  >
                    <CheckCircle2 size={12} className="inline mr-1" />
                    {"Close"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {available && visible.length < selected.length && (
        <button
          type="button"
          className="btn-secondary min-h-11 w-full text-sm"
          onClick={() => setLimit((value) => value + pageSize)}
        >
          Show more incidents
        </button>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone: "warn" | "danger" | "neutral";
}) {
  const cls =
    tone === "danger"
      ? "text-[color:var(--color-alert-red)]"
      : tone === "warn"
        ? "text-amber-600"
        : "text-foreground";
  return (
    <div className="surface min-w-0 p-4 sm:p-5">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`font-display mt-2 text-2xl sm:text-4xl ${cls}`}>{value ?? "—"}</div>
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const map = {
    open: {
      label: "Open",
      cls: "bg-[color:var(--color-alert-red)]/15 text-[color:var(--color-alert-red)]",
    },
    investigating: {
      label: "Investigating",
      cls: "bg-amber-100 text-amber-800",
    },
    closed: { label: "Closed", cls: "bg-success/15 text-success" },
  } as const;
  const m = map[status as Status] ?? { label: "Unverified status", cls: "bg-secondary" };
  return (
    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${m.cls}`}>
      {m.label}
    </span>
  );
}
