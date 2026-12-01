import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDate } from "@/lib/operational-day";
import { calibrationResult } from "@/lib/calibration-evidence";
import { Thermometer, PlusCircle, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/app/calibration")({ component: CalibrationPage });

const PAGE_SIZE = 50;
type Outcome = "all" | "passed" | "failed";

type Method = "ice_bath" | "boiling" | "reference" | "service";
interface Row {
  id: string;
  device: string;
  serial_no: string | null;
  method: Method;
  reference_c: number | null;
  measured_c: number | null;
  deviation_c: number | null;
  passed: boolean;
  next_due: string | null;
  performed_by: string | null;
  performed_at: string;
  notes: string | null;
}

const METHOD: Record<Method, string> = {
  ice_bath: "Ice bath (0 °C)",
  boiling: "Boiling point check (adjust for altitude)",
  reference: "Reference thermometer",
  service: "Service calibration",
};

function CalibrationPage() {
  const { user } = useAuth();
  if (!user?.organizationId) return null;
  return (
    <CalibrationWorkspace
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`}
    />
  );
}

function CalibrationWorkspace() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const canRecord = Boolean(user && locationId && user.role !== "inspector");
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [outcome, setOutcome] = useState<Outcome>("all");
  const requestId = useRef(0);
  const saving = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    device: "",
    serial_no: "",
    method: "ice_bath" as Method,
    reference_c: "0",
    measured_c: "",
    next_due: "",
    performed_by: "",
    notes: "",
  });

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setItems([]);
    setTotal(null);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const query = supabase
        .from("calibration_logs")
        .select("*", { count: "exact" })
        .eq("organization_id", organizationId);
      let scoped = locationId ? query.eq("location_id", locationId) : query;
      if (outcome !== "all") scoped = scoped.eq("passed", outcome === "passed");
      const result = await scoped
        .order("performed_at", { ascending: false })
        .order("id")
        .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
      if (request !== requestId.current) return;
      if (
        page > 0 &&
        (result.error?.code === "PGRST103" || (!result.error && result.data?.length === 0))
      ) {
        setPage(0);
        return;
      }
      if (result.error || !result.data || result.count === null) {
        throw new Error("Calibration evidence unavailable");
      }
      setItems(result.data as Row[]);
      setTotal(result.count);
    } catch {
      if (request === requestId.current) setLoadError(true);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, outcome, page]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const result = calibrationResult(f.reference_c, f.measured_c);
  const submit = async () => {
    if (!user || !organizationId || !locationId || !canRecord || saving.current) return;
    if (loading || loadError || !f.device.trim()) return;
    if (!result) {
      setErr("Enter both actual readings as finite decimal numbers.");
      return;
    }
    if (!result.passed && f.notes.trim().length < 10) {
      setErr("Record the corrective action for a failed check.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setErr(null);
    try {
      const { data, error } = await supabase
        .from("calibration_logs")
        .insert({
          user_id: user.id,
          organization_id: organizationId,
          location_id: locationId,
          device: f.device.trim(),
          serial_no: f.serial_no.trim() || null,
          method: f.method,
          reference_c: result.reference,
          measured_c: result.measured,
          deviation_c: result.deviation,
          passed: result.passed,
          next_due: f.next_due || null,
          performed_by: f.performed_by.trim() || null,
          notes: f.notes.trim() || null,
        })
        .select("id")
        .single();
      if (error || !data?.id) throw new Error("Calibration not confirmed");
      setF({
        device: "",
        serial_no: "",
        method: "ice_bath",
        reference_c: "0",
        measured_c: "",
        next_due: "",
        performed_by: "",
        notes: "",
      });
      setOpen(false);
      if (page !== 0 || outcome !== "all") {
        setOutcome("all");
        setPage(0);
      } else {
        await load();
      }
    } catch {
      setErr("The calibration could not be confirmed. Refresh before retrying.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const horizon = operationalDate(new Date(), "Europe/London", 30);
  const ready = !loading && !loadError && total !== null;
  const dueSoon = items.filter((item) => item.next_due && item.next_due <= horizon).length;
  const failed = items.filter((item) => !item.passed).length;

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="eyebrow">{"Instruments & verification"}</div>
          <h1 className="mt-1 text-3xl md:text-4xl">{"Thermometer calibration"}</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            {"Keep a traceable record of core, cold-store and handheld probe checks."}
          </p>
        </div>
        {canRecord && (
          <button
            disabled={!ready || busy}
            onClick={() => setOpen((o) => !o)}
            className="btn-alert-solid text-sm"
          >
            <PlusCircle size={16} className="inline mr-1.5" />
            Log calibration
          </button>
        )}
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Kpi
          label="Due within 30 days or overdue on this page"
          value={ready ? dueSoon : null}
          tone="warn"
        />
        <Kpi label="Failed checks on this page" value={ready ? failed : null} tone="danger" />
        <Kpi label="Matching checks" value={ready ? total : null} tone="neutral" />
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          Check outcome
          <select
            value={outcome}
            disabled={busy}
            className="min-h-11 rounded-lg border bg-card px-3"
            onChange={(event) => {
              setPage(0);
              setOutcome(event.target.value as Outcome);
            }}
          >
            <option value="all">All checks</option>
            <option value="failed">Failed checks</option>
            <option value="passed">Passed checks</option>
          </select>
        </label>
        {ready && total > 0 && (
          <nav aria-label="Calibration history pages" className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn-secondary min-h-11"
              disabled={page === 0 || busy}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span role="status" className="text-sm">
              {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + items.length} of {total}
            </span>
            <button
              type="button"
              className="btn-secondary min-h-11"
              disabled={(page + 1) * PAGE_SIZE >= total || busy}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </nav>
        )}
      </div>
      {loadError && (
        <div role="alert" className="surface space-y-2 p-4 text-sm">
          <p>Calibration evidence is unavailable.</p>
          <button type="button" onClick={() => void load()} className="btn-secondary min-h-11">
            Retry loading
          </button>
        </div>
      )}
      {err && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {err}
        </div>
      )}

      {open && canRecord && (
        <div className="surface p-5 grid md:grid-cols-4 gap-3">
          <input
            value={f.device}
            onChange={(e) => setF({ ...f, device: e.target.value })}
            placeholder={"Device (e.g. probe #1)"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm md:col-span-2"
          />
          <input
            value={f.serial_no}
            onChange={(e) => setF({ ...f, serial_no: e.target.value })}
            placeholder={"Serial no."}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <select
            value={f.method}
            aria-label="Calibration method"
            onChange={(e) => {
              const method = e.target.value as Method;
              setF({ ...f, method, reference_c: method === "ice_bath" ? "0" : "", measured_c: "" });
            }}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          >
            {(Object.keys(METHOD) as Method[]).map((k) => (
              <option key={k} value={k}>
                {METHOD[k]}
              </option>
            ))}
          </select>
          <input
            aria-label="Actual reference temperature in Celsius"
            value={f.reference_c}
            onChange={(e) => setF({ ...f, reference_c: e.target.value })}
            type="number"
            step="0.1"
            placeholder={"Ref °C"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            aria-label="Actual measured temperature in Celsius"
            value={f.measured_c}
            onChange={(e) => setF({ ...f, measured_c: e.target.value })}
            type="number"
            step="0.1"
            placeholder={"Measured °C"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            aria-label="Next calibration due date"
            value={f.next_due}
            onChange={(e) => setF({ ...f, next_due: e.target.value })}
            type="date"
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={f.performed_by}
            onChange={(e) => setF({ ...f, performed_by: e.target.value })}
            placeholder={"Performed by"}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <input
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            aria-label="Notes and corrective action"
            placeholder="Notes / corrective action if failed"
            className="md:col-span-3 rounded-lg border border-border bg-card px-3 py-2 text-sm"
          />
          <p className="text-xs text-muted-foreground md:col-span-4">
            {result ? `Recorded deviation: ${result.deviation} °C` : "Enter both actual readings."}{" "}
            The existing ±1 °C check is not a substitute for the instrument specification.
          </p>
          <button
            onClick={() => void submit()}
            disabled={busy || !ready || !result || !f.device.trim()}
            className="btn-alert-solid text-sm md:col-span-4 inline-flex items-center justify-center gap-2"
          >
            {busy && <Loader2 size={14} className="animate-spin" />}
            {"Save"}
          </button>
        </div>
      )}

      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : loadError ? (
          <p className="p-5 text-sm text-muted-foreground">Records unavailable.</p>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {outcome === "all"
              ? "No calibrations logged yet."
              : "No calibration checks match this outcome."}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((i) => (
              <li key={i.id} className="p-5 flex items-start gap-4">
                <span
                  className={`h-10 w-10 rounded-xl grid place-items-center shrink-0 ${i.passed ? "bg-success/15 text-success" : "bg-[color:var(--color-alert-red)]/15 text-[color:var(--color-alert-red)]"}`}
                >
                  {i.passed ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-lg">
                    {i.device}{" "}
                    {i.serial_no && (
                      <span className="text-muted-foreground text-sm">· {i.serial_no}</span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    <strong>{i.passed ? "Passed" : "Failed"}</strong>
                    <span>{METHOD[i.method]}</span>
                    {i.reference_c != null && i.measured_c != null && (
                      <span>
                        {i.reference_c} → <b className="text-foreground">{i.measured_c} °C</b> (Δ{" "}
                        {i.deviation_c ?? "—"})
                      </span>
                    )}
                    {i.next_due && (
                      <span>
                        {"Next due"}: <b className="text-foreground">{i.next_due}</b>
                      </span>
                    )}
                    <span>
                      {new Date(i.performed_at).toLocaleDateString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                    </span>
                  </div>
                  {i.notes && <div className="text-xs text-muted-foreground mt-1">{i.notes}</div>}
                </div>
                <Thermometer size={18} className="text-muted-foreground/50 shrink-0" />
              </li>
            ))}
          </ul>
        )}
      </div>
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
    <div className="surface p-5">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`font-display text-4xl mt-2 ${cls}`}>{value ?? "—"}</div>
    </div>
  );
}
