import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filterRecalls } from "@/lib/recall-search";
import { readEvidencePages } from "@/lib/evidence-pages";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  PackageX,
  AlertTriangle,
  ShieldAlert,
  PlusCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";

export const Route = createFileRoute("/app/recalls")({ component: RecallsPage });

interface Recall {
  id: string;
  product: string;
  batch: string | null;
  reason: string;
  severity: string;
  status: string;
  initiated_at: string;
  organization_id: string | null;
  location_id: string | null;
}

interface RecallDecision {
  id: string;
  recall_id: string;
  previous_status: string;
  next_status: string;
  decision_note: string;
  decided_at: string;
}

function RecallsPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId)
    return <p className="p-6">Choose an active organisation and premises to view recalls.</p>;
  return (
    <SiteRecalls key={JSON.stringify([user.id, user.organizationId, user.locationId, user.role])} />
  );
}

function SiteRecalls() {
  const { user } = useAuth();
  const role = user?.role;

  const canEdit = role === "owner" || role === "manager" || role === "chef";
  const canDecide = role === "owner" || role === "manager";

  const [rows, setRows] = useState<Recall[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ product: "", batch: "", reason: "", severity: "high" });
  const [decisions, setDecisions] = useState<RecallDecision[]>([]);
  const [draft, setDraft] = useState<{ id: string; nextStatus: string; reason: string } | null>(
    null,
  );
  const [transitionBusy, setTransitionBusy] = useState(false);

  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const matching = useMemo(() => filterRecalls(rows, query, status), [rows, query, status]);
  const historyByRecall = useMemo(() => {
    const history = new Map<string, RecallDecision[]>();
    for (const decision of decisions) {
      const entries = history.get(decision.recall_id);
      if (entries) entries.push(decision);
      else history.set(decision.recall_id, [decision]);
    }
    return history;
  }, [decisions]);
  const [visible, setVisible] = useState(25);
  const mounted = useRef(false);
  const request = useRef(0);
  const writing = useRef(false);
  const load = useCallback(async () => {
    if (!mounted.current || !user?.organizationId || !user.locationId) return;
    const generation = ++request.current;
    const current = () => mounted.current && generation === request.current;
    setLoading(true);
    setLoadError(false);
    setDraft(null);
    try {
      const [records, events] = await Promise.all([
        readEvidencePages<Recall>(
          (from, to) =>
            supabase
              .from("recalls")
              .select(
                "id,product,batch,reason,severity,status,initiated_at,organization_id,location_id",
                { count: "exact" },
              )
              .eq("organization_id", user.organizationId!)
              .or(`location_id.eq.${user.locationId},location_id.is.null`)
              .order("initiated_at", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          current,
        ),
        readEvidencePages<RecallDecision>(
          (from, to) =>
            (supabase as any)
              .from("recall_status_events")
              .select("id,recall_id,previous_status,next_status,decision_note,decided_at", {
                count: "exact",
              })
              .eq("organization_id", user.organizationId)
              .eq("location_id", user.locationId)
              .order("decided_at", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          current,
        ),
      ]);
      if (!current()) return;
      setRows(records);
      setDecisions(events);
    } catch {
      if (!current()) return;
      setRows([]);
      setDecisions([]);
      setLoadError(true);
    } finally {
      if (current()) setLoading(false);
    }
  }, [user?.organizationId, user?.locationId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const submit = async () => {
    if (!form.product.trim() || !form.reason.trim()) {
      setErr("Product and reason are required.");
      return;
    }
    if (!canEdit || writing.current || !user?.organizationId || !user.locationId) return;
    writing.current = true;
    setBusy(true);
    setErr(null);
    try {
      const { error } = await supabase.from("recalls").insert({
        product: form.product,
        batch: form.batch || null,
        reason: form.reason,
        severity: form.severity,
        status: "open",
        initiated_by: user?.id ?? null,
        organization_id: user?.organizationId,
        location_id: user?.locationId,
      });
      if (error) throw error;
      if (!mounted.current) return;
      setForm({ product: "", batch: "", reason: "", severity: "high" });
      setOpen(false);
      await load();
    } catch {
      if (mounted.current) {
        setErr("Recall could not be reported. Check the details and try again.");
      }
    } finally {
      writing.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const updateStatus = async () => {
    if (!draft || !canDecide || writing.current || loading || loadError) return;
    writing.current = true;
    try {
      setTransitionBusy(true);
      setErr(null);
      const recall = rows.find((row) => row.id === draft.id);
      const { error } = await (supabase as any).rpc("transition_recall_status", {
        p_recall_id: draft.id,
        p_expected_status: recall?.status,
        p_next_status: draft.nextStatus,
        p_reason: draft.reason,
      });
      if (error) throw error;
      await load();
    } catch {
      if (mounted.current) {
        setErr("Recall decision was not saved. Refresh the record and try again.");
      }
    } finally {
      writing.current = false;
      if (mounted.current) setTransitionBusy(false);
    }
  };

  const active = rows.filter((r) => r.status === "open").length;
  const quarantined = rows.filter((r) => r.status === "quarantined").length;

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="eyebrow">{"UK food safety · withdrawals and recalls"}</div>
          <h1 className="mt-1 text-3xl md:text-4xl">{"Recalls & quarantine"}</h1>
          <p className="text-muted-foreground mt-1">
            {
              "Record withdrawal decisions and review manually linked ingredient batches. Customer notifications and regulator feeds are not automated."
            }
          </p>
        </div>
        {canEdit && (
          <button onClick={() => setOpen((o) => !o)} className="btn-alert-solid text-sm">
            <PlusCircle size={16} className="inline mr-1.5" />
            {"Report recall"}
          </button>
        )}
      </div>

      <Link to="/app/traceability" className="inline-flex text-sm underline font-semibold">
        Investigate batch-to-sale traceability
      </Link>
      <button
        className="btn-secondary text-sm"
        disabled={loading || busy || transitionBusy}
        onClick={() => {
          setErr(null);
          void load();
        }}
      >
        Refresh recalls
      </button>
      {!loading && !loadError && (
        <div className="grid md:grid-cols-3 gap-4">
          <Kpi
            label={"Open recalls"}
            value={String(active)}
            tone={active > 0 ? "destructive" : undefined}
            icon={AlertTriangle}
          />
          <Kpi
            label={"Quarantined"}
            value={String(quarantined)}
            tone={quarantined > 0 ? "warning" : undefined}
            icon={ShieldAlert}
          />
          <Kpi
            label={"Closed"}
            value={String(rows.filter((r) => r.status === "closed").length)}
            tone="success"
            icon={CheckCircle2}
          />
        </div>
      )}

      {open && canEdit && (
        <div className="surface p-5 grid md:grid-cols-4 gap-3">
          <input
            value={form.product}
            onChange={(e) => setForm({ ...form, product: e.target.value })}
            placeholder={"Product"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.batch}
            onChange={(e) => setForm({ ...form, batch: e.target.value })}
            placeholder={"Lot #"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <select
            value={form.severity}
            onChange={(e) => setForm({ ...form, severity: e.target.value })}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          >
            <option value="high">{"High"}</option>
            <option value="medium">{"Medium"}</option>
            <option value="low">{"Low"}</option>
          </select>
          <button onClick={submit} disabled={busy} className="btn-alert-solid text-sm">
            {busy ? (
              <Loader2 size={14} className="inline animate-spin mr-1" />
            ) : (
              <PlusCircle size={14} className="inline mr-1" />
            )}
            {"Report"}
          </button>
          <input
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder={"Reason"}
            className="md:col-span-4 rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
        </div>
      )}

      {err && (
        <div className="rounded-lg bg-destructive/10 text-destructive text-sm px-3 py-2">{err}</div>
      )}

      {!loading && !loadError && rows.length > 0 && (
        <section
          aria-label="Filter recalls"
          className="surface grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end"
        >
          <label className="text-sm font-semibold">
            Search recalls
            <input
              type="search"
              className="input mt-1 min-h-11 w-full"
              placeholder="Product, lot number or reason"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisible(25);
              }}
            />
          </label>
          <label className="text-sm font-semibold">
            Status
            <select
              className="input mt-1 min-h-11 w-full"
              aria-label="Status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setVisible(25);
              }}
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="quarantined">Quarantined</option>
              <option value="closed">Closed</option>
            </select>
          </label>
          {(query || status) && (
            <button
              type="button"
              className="btn-secondary min-h-11 px-3"
              onClick={() => {
                setQuery("");
                setStatus("");
                setVisible(25);
              }}
            >
              Clear filters
            </button>
          )}
          <span role="status" className="text-xs text-muted-foreground sm:col-span-full">
            {matching.length} of {rows.length} recalls
          </span>
        </section>
      )}
      <div className="surface overflow-hidden">
        <div className="hidden xl:grid grid-cols-12 text-xs uppercase tracking-widest text-muted-foreground bg-secondary/60 px-5 py-3">
          <div className="col-span-3">{"Product"}</div>
          <div className="col-span-2">{"Lot"}</div>
          <div className="col-span-4">{"Reason"}</div>
          <div className="col-span-1 text-right">{"Severity"}</div>
          <div className="col-span-2 text-right">{"Status"}</div>
        </div>
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : loadError ? (
          <p role="alert" className="p-6 text-sm">
            Recall records or decision history could not be loaded in full. Refresh recalls to try
            again.
          </p>
        ) : matching.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {rows.length ? "No recalls match these filters." : "No recalls recorded."}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {matching.slice(0, visible).map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-1 xl:grid-cols-12 items-start px-5 py-3 text-sm gap-2"
              >
                <div className="xl:col-span-3 flex items-start gap-2">
                  <PackageX
                    size={14}
                    className={`mt-0.5 ${r.severity === "high" ? "text-destructive" : r.severity === "medium" ? "text-warning-foreground" : "text-muted-foreground"}`}
                  />
                  <div>
                    <div className="font-medium">{r.product}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(r.initiated_at).toLocaleDateString("en-GB")}
                    </div>
                  </div>
                </div>
                <div className="xl:col-span-2 font-mono text-xs">
                  <span className="xl:hidden">Lot · </span>
                  {r.batch || "–"}
                </div>
                <div className="xl:col-span-4 text-xs">{r.reason}</div>
                <div className="xl:col-span-1 xl:text-right">
                  <span
                    className={`text-[10px] font-bold uppercase ${r.severity === "high" ? "text-destructive" : r.severity === "medium" ? "text-warning-foreground" : "text-muted-foreground"}`}
                  >
                    {r.severity}
                  </span>
                </div>
                <div className="xl:col-span-2 xl:text-right">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${r.status === "closed" ? "bg-success/15 text-success" : r.status === "quarantined" ? "bg-warning/15 text-warning-foreground" : "bg-destructive/10 text-destructive"}`}
                  >
                    {r.status}
                  </span>
                  {canDecide && r.status !== "closed" && (
                    <div className="mt-2">
                      {draft?.id === r.id ? (
                        <div className="space-y-2">
                          <select
                            aria-label="New recall status"
                            value={draft.nextStatus}
                            onChange={(e) => setDraft({ ...draft, nextStatus: e.target.value })}
                            className="w-full rounded border border-border bg-card px-2 py-1 text-xs"
                          >
                            <option value="open">Reopen action</option>
                            <option value="quarantined">Quarantine</option>
                            <option value="closed">Close recall</option>
                          </select>
                          <textarea
                            aria-label="Reason for status change"
                            value={draft.reason}
                            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
                            minLength={12}
                            maxLength={2000}
                            placeholder="Decision reason (12–2000 characters)"
                            className="w-full rounded border border-border bg-card px-2 py-1 text-xs"
                            rows={2}
                          />
                          <div className="flex flex-wrap justify-end gap-2">
                            <button onClick={() => setDraft(null)} className="text-xs underline">
                              Cancel
                            </button>
                            <button
                              onClick={updateStatus}
                              disabled={
                                transitionBusy ||
                                draft.reason.trim().length < 12 ||
                                draft.nextStatus === r.status
                              }
                              className="btn-alert-solid text-xs disabled:opacity-50"
                            >
                              {transitionBusy ? "Saving…" : "Confirm decision"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          onClick={() =>
                            setDraft({
                              id: r.id,
                              nextStatus: r.status === "open" ? "quarantined" : "closed",
                              reason: "",
                            })
                          }
                          className="text-xs underline"
                        >
                          Change status
                        </button>
                      )}
                    </div>
                  )}
                  {(historyByRecall.get(r.id) ?? []).map((decision) => (
                    <div
                      key={decision.id}
                      className="mt-2 text-left text-[11px] text-muted-foreground"
                    >
                      <span className="font-semibold">
                        {decision.previous_status} → {decision.next_status}
                      </span>
                      <span> · {new Date(decision.decided_at).toLocaleString("en-GB")}</span>
                      <p>{decision.decision_note}</p>
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!loading && !loadError && visible < matching.length && (
        <button className="btn-secondary text-sm" onClick={() => setVisible((n) => n + 25)}>
          Show more recalls ({matching.length - visible} remaining)
        </button>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  tone?: "success" | "warning" | "destructive";
  icon: typeof PackageX;
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning-foreground"
        : tone === "destructive"
          ? "text-destructive"
          : "";
  return (
    <div className="surface p-5">
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
        <Icon size={14} className={`opacity-60 ${toneClass}`} />
      </div>
      <div className={`font-display text-3xl mt-2 ${toneClass}`}>{value}</div>
    </div>
  );
}
