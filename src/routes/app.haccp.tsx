import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { GovernedReviewCard } from "@/components/GovernedReviewCard";
import { can } from "@/lib/permissions";
import { haccpReviewIssues, haccpPlanSignature } from "@/lib/haccp-review";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  FileText,
  PlusCircle,
  Loader2,
  Trash2,
} from "lucide-react";

export const Route = createFileRoute("/app/haccp")({ component: HaccpPage });

interface Hazard {
  id: string;
  step: string;
  hazard: string;
  control: string;
  is_ccp: boolean;
  critical_limit: string | null;
  monitoring: string | null;
  corrective_action: string | null;
  status: string;
}

function HaccpPage() {
  const { user } = useAuth();
  if (!user?.organizationId) return null;
  return (
    <HaccpWorkspace
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}:${user.actionPermissions.join(",")}`}
    />
  );
}

function HaccpWorkspace() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const canEdit = Boolean(
    user && locationId && can(user.role, "haccp.editPlan", user.actionPermissions),
  );
  const canApprove = Boolean(
    user && locationId && can(user.role, "haccp.approvePlan", user.actionPermissions),
  );

  const [rows, setRows] = useState<Hazard[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [versionStatus, setVersionStatus] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [approvalStatement, setApprovalStatement] = useState("");
  const requestId = useRef(0);
  const writeLock = useRef(false);
  const [form, setForm] = useState({
    step: "",
    hazard: "",
    control: "",
    is_ccp: false,
    critical_limit: "",
    monitoring: "",
    corrective_action: "",
  });

  const readPlan = useCallback(async () => {
    if (!organizationId) throw new Error("Workspace required");
    const query = supabase
      .from("haccp_hazards")
      .select("*", { count: "exact" })
      .eq("organization_id", organizationId)
      .eq("status", "active");
    const scoped = locationId ? query.eq("location_id", locationId) : query;
    const result = await scoped.order("created_at", { ascending: false }).order("id").limit(1000);
    if (result.error || !result.data || result.count !== result.data.length) {
      throw new Error("Incomplete HACCP plan evidence");
    }
    return result.data as Hazard[];
  }, [organizationId, locationId]);

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setRows([]);
    setVersionStatus(null);
    setApprovalStatement("");
    try {
      const data = await readPlan();
      if (request === requestId.current) setRows(data);
    } catch {
      if (request === requestId.current) setLoadError(true);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [readPlan]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const write = async (task: () => Promise<void>) => {
    if (writeLock.current || loading || loadError || !locationId || !organizationId) return;
    writeLock.current = true;
    setBusy(true);
    setErr(null);
    setVersionStatus(null);
    try {
      await task();
    } catch {
      setErr("The change could not be confirmed. Refresh the plan before retrying.");
    } finally {
      writeLock.current = false;
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!canEdit || !organizationId || !locationId) return;
    const issues = haccpReviewIssues([{ id: "draft", ...form }]);
    if (issues.length) {
      setErr(issues[0]);
      return;
    }
    await write(async () => {
      const { data, error } = await supabase
        .from("haccp_hazards")
        .insert({
          organization_id: organizationId,
          location_id: locationId,
          step: form.step.trim(),
          hazard: form.hazard.trim(),
          control: form.control.trim(),
          is_ccp: form.is_ccp,
          critical_limit: form.critical_limit.trim() || null,
          monitoring: form.monitoring.trim() || null,
          corrective_action: form.corrective_action.trim() || null,
        })
        .select("id")
        .single();
      if (error || !data?.id) throw new Error("Hazard not confirmed");
      setForm({
        step: "",
        hazard: "",
        control: "",
        is_ccp: false,
        critical_limit: "",
        monitoring: "",
        corrective_action: "",
      });
      setOpen(false);
      await load();
    });
  };

  const remove = async (id: string) => {
    if (!canEdit || !organizationId || !locationId) return;
    if (!window.confirm("Archive this hazard? Existing approved versions are retained.")) return;
    await write(async () => {
      const { data, error } = await supabase
        .from("haccp_hazards")
        .update({ status: "archived" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("id", id)
        .select("id")
        .single();
      if (error || data?.id !== id) throw new Error("Archive not confirmed");
      await load();
    });
  };

  const reviewIssues = haccpReviewIssues(rows);
  const recordVersion = async (approve: boolean) => {
    if (approve ? !canApprove : !canEdit) return;
    if (reviewIssues.length) return;
    const statement = approvalStatement.trim();
    if (approve && statement.length < 10) return;
    await write(async () => {
      const current = await readPlan();
      if (haccpPlanSignature(current) !== haccpPlanSignature(rows)) {
        await load();
        setErr("The plan changed. Review the refreshed evidence before submitting a version.");
        return;
      }
      const { data, error } = await supabase.rpc("record_haccp_plan", {
        p_plan: current as unknown as import("@/integrations/supabase/types").Json,
        p_approve: approve,
        p_statement: approve ? statement : undefined,
      });
      const result = data as Record<string, unknown> | null;
      if (
        error ||
        !result ||
        typeof result.id !== "string" ||
        typeof result.version !== "number" ||
        result.status !== (approve ? "approved" : "in_review")
      ) {
        throw new Error("Plan version not confirmed");
      }
      setVersionStatus(`Version ${result.version} · ${result.status}`);
      setApprovalStatement("");
    });
  };

  const ccpCount = rows.filter((r) => r.is_ccp).length;

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">HACCP · Live</div>
          <h1 className="mt-1 text-3xl md:text-4xl">{"HACCP plan"}</h1>
          <p className="text-muted-foreground mt-1">
            {"Hazard analysis and critical control points — live from the database."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!loading && !loadError && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
              <CheckCircle2 size={12} /> {rows.length} hazards · {ccpCount} CCP
            </span>
          )}
          {canEdit && (
            <button
              disabled={busy || loading || loadError}
              onClick={() => setOpen((o) => !o)}
              className="btn-alert-solid text-sm"
            >
              <PlusCircle size={14} className="inline mr-1.5" />
              {"Add step"}
            </button>
          )}
        </div>
      </div>

      <GovernedReviewCard entry="haccp" />

      <div className="surface p-5">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary grid place-items-center">
            <ShieldCheck size={18} />
          </div>
          <div className="flex-1">
            <div className="text-sm font-medium">{"Human approval required"}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {"Changes to the HACCP plan must be documented and approved."}
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Link to="/app/inspection" className="btn-outline text-xs py-1.5 px-3">
              <FileText size={14} className="inline mr-1" /> Inspection evidence
            </Link>
            {canEdit && (
              <button
                disabled={busy || loading || loadError || reviewIssues.length > 0}
                onClick={() => void recordVersion(false)}
                className="btn-outline text-xs py-1.5 px-3"
              >
                Submit for review
              </button>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {locationId
            ? "This plan covers the selected premises."
            : "Read-only view across permitted premises. Select a site before making changes."}{" "}
          A saved version is not an official food hygiene rating.
        </p>
        {!loading && !loadError && reviewIssues.length > 0 && (
          <div className="mt-3 rounded-lg border border-border p-3 text-sm">
            <p className="font-semibold">Before submitting a version</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {reviewIssues.map((issue, index) => (
                <li key={index}>{issue}</li>
              ))}
            </ul>
          </div>
        )}
        {canApprove && (
          <div className="mt-4 space-y-2">
            <label className="block text-sm font-semibold">
              Management approval statement
              <textarea
                value={approvalStatement}
                onChange={(event) => setApprovalStatement(event.target.value)}
                disabled={busy || loading || loadError}
                maxLength={2000}
                className="mt-1 min-h-20 w-full rounded-lg border border-border bg-card p-3"
              />
            </label>
            <button
              type="button"
              disabled={
                busy ||
                loading ||
                loadError ||
                reviewIssues.length > 0 ||
                approvalStatement.trim().length < 10
              }
              onClick={() => void recordVersion(true)}
              className="btn-primary min-h-11 text-sm"
            >
              Approve reviewed version
            </button>
          </div>
        )}
        {versionStatus && (
          <div
            role="status"
            className="mt-3 rounded-lg bg-success/10 px-3 py-2 text-xs text-success"
          >
            {versionStatus}
          </div>
        )}
      </div>

      {open && canEdit && (
        <div className="surface p-5 grid md:grid-cols-3 gap-3">
          <input
            value={form.step}
            onChange={(e) => setForm({ ...form, step: e.target.value })}
            placeholder={"Step (e.g. Goods receiving)"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.hazard}
            onChange={(e) => setForm({ ...form, hazard: e.target.value })}
            placeholder={"Hazard"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.control}
            onChange={(e) => setForm({ ...form, control: e.target.value })}
            placeholder={"Control"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.critical_limit}
            onChange={(e) => setForm({ ...form, critical_limit: e.target.value })}
            placeholder={"Critical limit"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.monitoring}
            onChange={(e) => setForm({ ...form, monitoring: e.target.value })}
            placeholder={"Monitoring"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={form.corrective_action}
            onChange={(e) => setForm({ ...form, corrective_action: e.target.value })}
            placeholder={"Corrective action"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              checked={form.is_ccp}
              onChange={(e) => setForm({ ...form, is_ccp: e.target.checked })}
            />
            {"Critical Control Point (CCP)"}
          </label>
          <button
            onClick={() => void submit()}
            disabled={busy || loading || loadError}
            className="btn-alert-solid text-sm"
          >
            {busy ? (
              <Loader2 size={14} className="inline animate-spin mr-1" />
            ) : (
              <PlusCircle size={14} className="inline mr-1" />
            )}
            {"Save"}
          </button>
        </div>
      )}

      {err && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {err}
        </div>
      )}
      {loadError && (
        <div role="alert" className="surface space-y-2 p-4 text-sm">
          <p>Plan evidence is unavailable or incomplete. No version can be submitted.</p>
          <button type="button" onClick={() => void load()} className="btn-secondary min-h-11">
            Retry loading plan
          </button>
        </div>
      )}

      <div className="surface overflow-hidden">
        <div className="hidden md:grid grid-cols-12 text-xs uppercase tracking-widest text-muted-foreground bg-secondary/60 px-5 py-3">
          <div className="col-span-2">{"Step"}</div>
          <div className="col-span-3">{"Hazard"}</div>
          <div className="col-span-1">CCP</div>
          <div className="col-span-2">{"Limit"}</div>
          <div className="col-span-2">{"Monitoring"}</div>
          <div className="col-span-2">{"Action"}</div>
        </div>
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : loadError ? (
          <p className="p-5 text-sm text-muted-foreground">Hazard records unavailable.</p>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No visible HACCP hazards for this scope.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {rows.map((r) => (
              <div
                key={r.id}
                className="grid grid-cols-1 md:grid-cols-12 px-5 py-4 text-sm items-start gap-2 group"
              >
                <div className="md:col-span-2 font-medium">{r.step}</div>
                <div className="md:col-span-3 text-muted-foreground">
                  {r.hazard}
                  <div className="text-xs mt-0.5 text-foreground/70">{r.control}</div>
                </div>
                <div className="md:col-span-1">
                  {r.is_ccp ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 text-destructive px-2 py-0.5 text-[10px] font-bold uppercase">
                      <AlertTriangle size={10} /> CCP
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">–</span>
                  )}
                </div>
                <div className="md:col-span-2 text-xs">{r.critical_limit || "–"}</div>
                <div className="md:col-span-2 text-xs text-muted-foreground">
                  {r.monitoring || "–"}
                </div>
                <div className="md:col-span-2 text-xs text-muted-foreground flex items-start justify-between gap-2">
                  <span>{r.corrective_action || "–"}</span>
                  {canEdit && (
                    <button
                      onClick={() => void remove(r.id)}
                      disabled={busy || loading || loadError}
                      aria-label={`Archive hazard: ${r.step}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-destructive"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
