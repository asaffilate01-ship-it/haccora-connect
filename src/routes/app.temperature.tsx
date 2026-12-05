import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { calibrationResult } from "@/lib/calibration-evidence";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { Thermometer, CheckCircle2, AlertTriangle, Loader2, PlusCircle } from "lucide-react";

export const Route = createFileRoute("/app/temperature")({ component: TemperaturePage });

type Preset = { id: string; name: string; min: number | null; max: number | null };
const PRESETS: Preset[] = [
  { id: "cold1", name: "Cold room 1", min: 0, max: 5 },
  { id: "cold2", name: "Cold room 2", min: 0, max: 5 },
  { id: "freezer", name: "Freezer", min: -22, max: -18 },
  { id: "hot", name: "Hot holding", min: 63, max: null },
  { id: "core", name: "Cooking core", min: null, max: null },
  { id: "reheat", name: "Reheating", min: null, max: null },
  { id: "cool", name: "Cooling", min: null, max: null },
  { id: "delivery", name: "Food delivery", min: null, max: null },
];

interface Row {
  id: string;
  location: string;
  reading: number;
  target_min: number | null;
  target_max: number | null;
  status: string;
  logged_at: string;
  note: string | null;
  user_id: string;
}

function TemperaturePage() {
  const { user } = useAuth();
  if (!user?.organizationId) return null;
  return (
    <SiteTemperature key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`} />
  );
}

function SiteTemperature() {
  const { user } = useAuth();
  const organizationId = user?.organizationId;
  const locationId = user?.locationId;
  const canWrite = user?.role !== "inspector";

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>(PRESETS[0]);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [subject, setSubject] = useState("");
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const generation = useRef(0);
  const saving = useRef(false);
  const custom = preset.min === null && preset.max === null;
  const readNumber = (text: string) => calibrationResult("0", text)?.measured ?? null;
  const lower = custom ? readNumber(min) : preset.min;
  const upper = custom ? readNumber(max) : preset.max;

  const load = useCallback(async () => {
    const request = ++generation.current;
    setRows([]);
    setTotal(null);
    setLoading(true);
    setLoadError(false);
    try {
      if (!organizationId) throw new Error("Workspace required");
      const query = supabase
        .from("temperature_logs")
        .select("*", { count: "exact" })
        .eq("organization_id", organizationId);
      const scoped = locationId ? query.eq("location_id", locationId) : query;
      const result = await scoped.order("logged_at", { ascending: false }).order("id").limit(50);
      if (request !== generation.current) return;
      if (result.error || !result.data || result.count === null) throw new Error("Unavailable");
      setRows(result.data as Row[]);
      setTotal(result.count);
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
    if (
      !user ||
      !canWrite ||
      !organizationId ||
      !locationId ||
      saving.current ||
      loading ||
      loadError
    )
      return;
    const v = readNumber(value);
    if (v === null) {
      setErr("Enter an actual decimal reading between -100 and 300 °C.");
      return;
    }
    if (
      !subject.trim() ||
      (custom &&
        ((!min.trim() && !max.trim()) ||
          (min.trim() && lower === null) ||
          (max.trim() && upper === null))) ||
      (lower !== null && upper !== null && lower > upper)
    ) {
      setErr("Enter the food, batch or equipment and valid site-approved limits.");
      return;
    }
    const status =
      (lower !== null && v < lower) || (upper !== null && v > upper) ? "out_of_range" : "in_range";
    if ((custom || status === "out_of_range") && note.trim().length < 12) {
      setErr("Record the approved method, time evidence or corrective action in the note.");
      return;
    }
    saving.current = true;
    setBusy(true);
    setErr(null);
    try {
      const { data, error } = await supabase
        .from("temperature_logs")
        .insert({
          user_id: user.id,
          organization_id: organizationId,
          location_id: locationId,
          location: `${preset.name}: ${subject.trim()}`,
          reading: v,
          target_min: lower,
          target_max: upper,
          status,
          note: note.trim() || null,
          logged_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error || !data?.id) throw new Error("Not confirmed");
      setValue("");
      setNote("");
      await load();
    } catch {
      setErr("The reading could not be saved. Check your access and try again.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div>
        <div className="eyebrow">{"Monitoring"}</div>
        <h1 className="mt-1 text-3xl md:text-4xl">{"Temperatures"}</h1>
        <p className="text-muted-foreground mt-1">
          Record actual food and equipment readings at the selected kitchen. A reading within its
          recorded limits is not proof that a cooking time or HACCP process has been met.
        </p>
      </div>

      {canWrite && locationId ? (
        <div className="surface p-4 sm:p-5 grid sm:grid-cols-2 md:grid-cols-6 gap-3">
          <select
            aria-label="Temperature location and limits"
            value={preset.id}
            onChange={(e) => setPreset(PRESETS.find((p) => p.id === e.target.value) ?? PRESETS[0])}
            className="sm:col-span-2 md:col-span-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Food, batch or equipment identifier"
            value={subject}
            maxLength={120}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Food / batch / equipment"
            className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm md:col-span-2"
          />
          {custom && (
            <>
              <input
                aria-label="Site-approved minimum Celsius"
                value={min}
                onChange={(e) => setMin(e.target.value)}
                placeholder="Minimum °C (if applicable)"
                className="field"
              />
              <input
                aria-label="Site-approved maximum Celsius"
                value={max}
                onChange={(e) => setMax(e.target.value)}
                placeholder="Maximum °C (if applicable)"
                className="field"
              />
            </>
          )}
          <input
            aria-label="Temperature reading in Celsius"
            type="number"
            step="0.1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="°C"
            className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
          />
          <input
            aria-label="Evidence note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Method, duration, batch or corrective action"
            className="sm:col-span-2 md:col-span-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm"
          />
          <button
            onClick={submit}
            disabled={busy || loading || loadError}
            className="btn-alert-solid min-h-11 text-sm inline-flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <PlusCircle size={14} />}
            {"Save"}
          </button>
        </div>
      ) : (
        <div className="surface flex items-start gap-3 border-primary/20 bg-primary/5 p-4 text-sm">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" />
          <div>
            <div className="font-semibold">Read-only evidence</div>
            <p className="mt-0.5 text-muted-foreground">
              Inspector access can review temperature history but cannot add or change records.
              Operational recording requires a selected kitchen.
            </p>
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {custom
          ? "Use the limits and time criteria validated for this product and process."
          : `Recorded target: ${lower ?? "no minimum"} to ${upper ?? "no maximum"} °C. Confirm suitability for this site.`}
      </p>
      {loadError && (
        <div role="alert" className="surface space-y-2 p-4 text-sm">
          <p>Temperature records could not be loaded.</p>
          <button type="button" onClick={() => void load()} className="btn-secondary min-h-11">
            Retry loading
          </button>
        </div>
      )}
      {!loading && !loadError && (
        <p className="text-xs text-muted-foreground">
          Showing {rows.length} of {total} visible readings.
        </p>
      )}
      {err && (
        <div className="rounded-lg bg-destructive/10 text-destructive text-sm px-3 py-2">{err}</div>
      )}

      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : loadError ? null : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {canWrite && locationId
              ? "No readings yet. Log the first one above."
              : "No visible readings for your granted access."}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const ok = r.status === "in_range";
              return (
                <li
                  key={r.id}
                  className="p-4 flex flex-wrap items-start gap-3 sm:items-center sm:gap-4"
                >
                  <span
                    className={`h-10 w-10 rounded-xl grid place-items-center shrink-0 ${ok ? "bg-success/15 text-success" : "bg-[color:var(--color-alert-red)]/15 text-[color:var(--color-alert-red)]"}`}
                  >
                    {ok ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm">{r.location}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.target_min ?? "–"}…{r.target_max ?? "–"} °C ·{" "}
                      {new Date(r.logged_at).toLocaleString("en-GB", { timeZone: "Europe/London" })}
                    </div>
                    {r.note && <div className="text-xs text-muted-foreground mt-0.5">{r.note}</div>}
                  </div>
                  <div
                    className={`ml-auto whitespace-nowrap font-display text-xl sm:text-2xl ${ok ? "" : "text-[color:var(--color-alert-red)]"}`}
                  >
                    <Thermometer size={14} className="inline mr-1 opacity-60" />
                    {Number(r.reading).toFixed(1)} °C
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
