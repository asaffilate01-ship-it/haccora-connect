import { createFileRoute, Link } from "@tanstack/react-router";
import { AssetWorkspacePanel } from "@/components/AssetWorkspacePanel";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Plus,
  Printer,
  QrCode,
  Save,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { renderQrDataUrl } from "@/lib/qr";
import { assetEvidenceLocation, assetEvidenceTime } from "@/lib/asset-evidence-display";
import {
  configuredRange,
  dueDate,
  measurementForEvent,
  previewMeasurement,
} from "@/lib/equipment-measurement";

export const Route = createFileRoute("/app/assets/$assetId")({ component: AssetDetailPage });

type Asset = {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  asset_code: string;
  qr_token: string;
  name: string;
  category: string | null;
  location: string | null;
  manufacturer: string | null;
  model: string | null;
  serial: string | null;
  purchase_date: string | null;
  warranty_expires_at: string | null;
  last_service_at: string | null;
  next_service_at: string | null;
  notes: string | null;
  status: string;
  retired_at: string | null;
};
type AssetEvent = {
  id: string;
  event_type: string;
  outcome: string;
  title: string;
  notes: string | null;
  measured_value: number | null;
  measured_unit: string | null;
  next_due_at: string | null;
  corrective_action: string | null;
  schedule_id: string | null;
  recorded_by_name: string;
  recorded_at: string;
  scan_session_id: string | null;
  scan_recorded_at: string | null;
  scan_latitude: number | null;
  scan_longitude: number | null;
  scan_accuracy_metres: number | null;
};
type ActiveScan = {
  scan_session_id: string;
  scanned_at: string;
  client_scanned_at: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy_metres: number | null;
};
type AssetCheckSchedule = {
  id: string;
  name: string;
  instructions: string | null;
  event_type: string;
  frequency_days: number;
  measured_unit: string | null;
  minimum_value: number | null;
  maximum_value: number | null;
  last_completed_at: string | null;
  next_due_at: string;
  active: boolean;
};

const emptyEvent = {
  event_type: "inspection",
  outcome: "pass",
  title: "",
  notes: "",
  measured_value: "",
  measured_unit: "",
  next_due_at: "",
  corrective_action: "",
  schedule_id: "",
};

const emptySchedule = {
  name: "",
  instructions: "",
  event_type: "inspection",
  frequency_days: "7",
  measured_unit: "",
  minimum_value: "",
  maximum_value: "",
  next_due_at: new Date().toISOString().slice(0, 10),
};

function AssetDetailPage() {
  const { assetId } = Route.useParams();
  const { user } = useAuth();
  const canManage = user ? can(user.role, "assets.manage", user.actionPermissions) : false;
  const canRecord = user ? can(user.role, "assets.record", user.actionPermissions) : false;
  const [asset, setAsset] = useState<Asset | null>(null);
  const [events, setEvents] = useState<AssetEvent[]>([]);
  const [schedules, setSchedules] = useState<AssetCheckSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eventOpen, setEventOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [form, setForm] = useState(emptyEvent);
  const [scheduleForm, setScheduleForm] = useState(emptySchedule);
  const [edit, setEdit] = useState({
    name: "",
    location: "",
    manufacturer: "",
    model: "",
    serial: "",
    next_service_at: "",
    notes: "",
  });
  const [qr, setQr] = useState("");
  const [activeScan, setActiveScan] = useState<ActiveScan | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const assetResult = await supabase
      .from("assets")
      .select("*")
      .eq("qr_token", assetId)
      .maybeSingle();
    if (assetResult.error || !assetResult.data) {
      setError(
        assetResult.error?.message || "Equipment not found or your access does not include it.",
      );
      setLoading(false);
      return;
    }
    const nextAsset = assetResult.data as Asset;
    const [eventResult, scheduleResult] = await Promise.all([
      (supabase as any)
        .from("asset_events")
        .select(
          "id,event_type,outcome,title,notes,measured_value,measured_unit,next_due_at,corrective_action,schedule_id,recorded_by_name,recorded_at,scan_session_id,scan_recorded_at,scan_latitude,scan_longitude,scan_accuracy_metres",
        )
        .eq("asset_id", nextAsset.id)
        .order("recorded_at", { ascending: false })
        .limit(250),
      supabase
        .from("asset_check_schedules")
        .select(
          "id,name,instructions,event_type,frequency_days,measured_unit,minimum_value,maximum_value,last_completed_at,next_due_at,active",
        )
        .eq("asset_id", nextAsset.id)
        .eq("active", true)
        .order("next_due_at"),
    ]);
    setAsset(nextAsset);
    setEvents((eventResult.data ?? []) as AssetEvent[]);
    setSchedules((scheduleResult.data ?? []) as AssetCheckSchedule[]);
    setEdit({
      name: nextAsset.name,
      location: nextAsset.location || "",
      manufacturer: nextAsset.manufacturer || "",
      model: nextAsset.model || "",
      serial: nextAsset.serial || "",
      next_service_at: nextAsset.next_service_at || "",
      notes: nextAsset.notes || "",
    });
    if (eventResult.error || scheduleResult.error)
      setError(
        eventResult.error?.message || scheduleResult.error?.message || "Unable to load checks.",
      );
    setLoading(false);
  }, [assetId]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!asset || typeof window === "undefined") return;
    setQr(renderQrDataUrl(`${window.location.origin}/app/assets/${asset.qr_token}`));
    try {
      const value = window.sessionStorage.getItem(`haccora-asset-scan:${asset.qr_token}`);
      setActiveScan(value ? (JSON.parse(value) as ActiveScan) : null);
    } catch {
      setActiveScan(null);
    }
  }, [asset]);

  const addEvent = async () => {
    if (!asset?.organization_id || !user || form.title.trim().length < 2) {
      setError("Add a short event title before saving.");
      return;
    }
    const schedule = schedules.find((item) => item.id === form.schedule_id);
    let measurement: ReturnType<typeof measurementForEvent>;
    let nextDue: string | null;
    try {
      measurement = measurementForEvent(
        form.measured_value,
        form.measured_unit,
        schedule,
        Boolean(form.schedule_id),
      );
      nextDue = dueDate(form.next_due_at, false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Invalid measurement or date.");
      return;
    }
    setBusy(true);
    setError(null);
    const finalOutcome = measurement.outsideRange ? "fail" : form.outcome;
    if (["fail", "open"].includes(finalOutcome) && form.corrective_action.trim().length < 2) {
      setBusy(false);
      setError("Record the corrective action before saving a failed or open result.");
      return;
    }
    const { error: insertError } = await (supabase as any).from("asset_events").insert({
      organization_id: asset.organization_id,
      location_id: asset.location_id,
      asset_id: asset.id,
      event_type: form.event_type,
      outcome: finalOutcome,
      title: form.title.trim(),
      notes: form.notes.trim() || null,
      measured_value: measurement.reading,
      measured_unit: measurement.unit,
      next_due_at: nextDue,
      corrective_action: form.corrective_action.trim() || null,
      schedule_id: form.schedule_id || null,
      recorded_by: user.id,
      scan_session_id: activeScan?.scan_session_id ?? null,
    });
    setBusy(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    setForm(emptyEvent);
    setEventOpen(false);
    if (activeScan) {
      try {
        window.sessionStorage.removeItem(`haccora-asset-scan:${asset.qr_token}`);
      } catch {
        // The server-side scan and equipment event are already durable.
      }
      setActiveScan(null);
    }
    await load();
  };

  const createSchedule = async () => {
    if (!asset?.organization_id || !user || scheduleForm.name.trim().length < 2) return;
    const frequency = Number(scheduleForm.frequency_days);
    if (
      !/^\d+$/.test(scheduleForm.frequency_days.trim()) ||
      !Number.isInteger(frequency) ||
      frequency < 1 ||
      frequency > 3660
    ) {
      setError("Frequency must be between 1 and 3,660 days.");
      return;
    }
    let range: ReturnType<typeof configuredRange>;
    let due: string;
    try {
      range = configuredRange(
        scheduleForm.minimum_value,
        scheduleForm.maximum_value,
        scheduleForm.measured_unit,
      );
      const parsedDue = dueDate(scheduleForm.next_due_at, true);
      if (!parsedDue) throw new Error("Enter a valid due date.");
      due = parsedDue;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Invalid check setup.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: insertError } = await supabase.from("asset_check_schedules").insert({
      organization_id: asset.organization_id,
      location_id: asset.location_id,
      asset_id: asset.id,
      name: scheduleForm.name.trim(),
      instructions: scheduleForm.instructions.trim() || null,
      event_type: scheduleForm.event_type,
      frequency_days: frequency,
      measured_unit: range.unit,
      minimum_value: range.minimum,
      maximum_value: range.maximum,
      next_due_at: due,
      created_by: user.id,
    });
    setBusy(false);
    if (insertError) setError(insertError.message);
    else {
      setScheduleForm(emptySchedule);
      setScheduleOpen(false);
      await load();
    }
  };

  const beginScheduledCheck = (schedule: AssetCheckSchedule) => {
    setForm({
      ...emptyEvent,
      schedule_id: schedule.id,
      event_type: schedule.event_type,
      title: schedule.name,
      measured_unit: schedule.measured_unit || "",
    });
    setEventOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveDetails = async () => {
    if (!asset || edit.name.trim().length < 2) return;
    setBusy(true);
    const { error: updateError } = await supabase
      .from("assets")
      .update({
        name: edit.name.trim(),
        location: edit.location.trim() || null,
        manufacturer: edit.manufacturer.trim() || null,
        model: edit.model.trim() || null,
        serial: edit.serial.trim() || null,
        next_service_at: edit.next_service_at || null,
        notes: edit.notes.trim() || null,
      })
      .eq("id", asset.id);
    setBusy(false);
    if (updateError) setError(updateError.message);
    else {
      setEditOpen(false);
      await load();
    }
  };

  const retire = async () => {
    if (
      !asset ||
      !window.confirm("Retire this asset? Its QR and complete history will remain available.")
    )
      return;
    const { error: updateError } = await supabase
      .from("assets")
      .update({ retired_at: new Date().toISOString(), status: "retired" })
      .eq("id", asset.id);
    if (updateError) setError(updateError.message);
    else await load();
  };

  const timeline = useMemo(
    () => events.map((event, index) => ({ ...event, latest: index === 0 })),
    [events],
  );
  const selectedSchedule = schedules.find((item) => item.id === form.schedule_id);
  const currentReading = previewMeasurement(form.measured_value);
  const readingOutsideRange =
    selectedSchedule &&
    currentReading !== null &&
    Number.isFinite(currentReading) &&
    ((selectedSchedule.minimum_value !== null && currentReading < selectedSchedule.minimum_value) ||
      (selectedSchedule.maximum_value !== null && currentReading > selectedSchedule.maximum_value));
  const needsCorrectiveAction =
    ["fail", "open"].includes(form.outcome) || Boolean(readingOutsideRange);

  if (loading)
    return (
      <div className="p-10 text-center text-sm text-muted-foreground">
        <Loader2 size={16} className="mr-2 inline animate-spin" />
        Loading equipment history…
      </div>
    );
  if (!asset)
    return (
      <div className="p-6">
        <div className="surface p-6 text-sm text-destructive">{error}</div>
        <Link to="/app/assets" className="mt-3 inline-flex text-sm text-primary">
          Back to assets
        </Link>
      </div>
    );

  return (
    <div className="p-4 md:p-7 space-y-5">
      <header className="no-print flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to="/app/assets"
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground"
          >
            <ArrowLeft size={12} /> Assets
          </Link>
          <div className="eyebrow">
            {asset.asset_code} · {asset.location || "Equipment"}
          </div>
          <h1 className="mt-1 text-2xl md:text-3xl">{asset.name}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {[asset.manufacturer, asset.model, asset.serial && `Serial ${asset.serial}`]
              .filter(Boolean)
              .join(" · ") || "Equipment details not yet completed"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary text-xs" onClick={() => window.print()}>
            <Printer size={14} /> Print label
          </button>
          {canManage && (
            <button
              className="btn-secondary text-xs"
              onClick={() => setEditOpen((value) => !value)}
            >
              <Wrench size={14} /> Edit details
            </button>
          )}
          {canManage && !asset.retired_at && (
            <button
              className="btn-secondary text-xs"
              onClick={() => setScheduleOpen((value) => !value)}
            >
              <CalendarCheck size={14} /> Schedule check
            </button>
          )}
          {canRecord && !asset.retired_at && (
            <button
              className="btn-alert-solid text-xs"
              onClick={() => setEventOpen((value) => !value)}
            >
              <Plus size={14} /> Add record
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="no-print rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {activeScan && (
        <section className="no-print flex flex-wrap items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm">
          <QrCode size={19} className="text-success" />
          <div className="min-w-0 flex-1">
            <div className="font-bold">This exact asset was identified by QR</div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Server scan time {assetEvidenceTime(activeScan.scanned_at)}
              {" · "}
              {assetEvidenceLocation(
                activeScan.latitude,
                activeScan.longitude,
                activeScan.accuracy_metres,
              )}
            </div>
          </div>
          <span className="rounded-full bg-card px-3 py-1 text-xs font-bold">
            Linked to next record
          </span>
        </section>
      )}

      <section className="no-print grid gap-3 md:grid-cols-[220px_1fr]">
        <div className="surface p-4 text-center">
          <img className="mx-auto h-36 w-36" src={qr} alt={`QR code for ${asset.name}`} />
          <div className="mt-2 font-mono text-xs font-bold">{asset.asset_code}</div>
          <p className="mt-1 text-xs text-muted-foreground">
            The QR opens this protected record. Sign-in and tenant permissions are still required.
          </p>
        </div>
        <div className="surface grid grid-cols-2 gap-px overflow-hidden bg-border md:grid-cols-4">
          <Fact
            label="Status"
            value={asset.retired_at ? "Retired" : asset.status}
            icon={asset.status === "attention" ? AlertTriangle : CheckCircle2}
          />
          <Fact
            label="Last serviced"
            value={
              asset.last_service_at
                ? new Date(asset.last_service_at).toLocaleDateString("en-GB")
                : "No record"
            }
            icon={History}
          />
          <Fact
            label="Next due"
            value={
              asset.next_service_at
                ? new Date(asset.next_service_at).toLocaleDateString("en-GB")
                : "Not scheduled"
            }
            icon={Clock}
          />
          <Fact label="Records shown" value={`${events.length} records`} icon={ShieldCheck} />
          <div className="col-span-2 bg-card p-4 text-xs">
            <span className="text-muted-foreground">Equipment</span>
            <p className="mt-1">
              {asset.category || "Other"} · {asset.manufacturer || "Maker not recorded"} ·{" "}
              {asset.model || "Model not recorded"}
            </p>
          </div>
          <div className="col-span-2 bg-card p-4 text-xs">
            <span className="text-muted-foreground">Notes</span>
            <p className="mt-1 whitespace-pre-wrap">{asset.notes || "No standing notes."}</p>
          </div>
        </div>
      </section>

      {user &&
        user.serviceStatus === "active" &&
        user.role !== "inspector" &&
        !asset.retired_at &&
        asset.organization_id === user.organizationId &&
        asset.location_id === user.locationId &&
        user.locationId && (
          <AssetWorkspacePanel
            key={`${user.id}:${asset.id}:${user.locationId}`}
            assetId={asset.id}
            scopeKey={`${user.id}:${user.organizationId}:${user.locationId}`}
            category={asset.category}
            scanId={activeScan?.scan_session_id ?? null}
            onRecorded={() => {
              try {
                window.sessionStorage.removeItem(`haccora-asset-scan:${asset.qr_token}`);
              } catch {
                // The server has already recorded the daily check.
              }
              setActiveScan(null);
              void load();
            }}
          />
        )}

      {editOpen && canManage && (
        <section className="no-print surface grid gap-3 p-4 md:grid-cols-3">
          <Field
            label="Name"
            value={edit.name}
            set={(value) => setEdit({ ...edit, name: value })}
          />
          <Field
            label="Area/location"
            value={edit.location}
            set={(value) => setEdit({ ...edit, location: value })}
          />
          <Field
            label="Serial"
            value={edit.serial}
            set={(value) => setEdit({ ...edit, serial: value })}
          />
          <Field
            label="Manufacturer"
            value={edit.manufacturer}
            set={(value) => setEdit({ ...edit, manufacturer: value })}
          />
          <Field
            label="Model"
            value={edit.model}
            set={(value) => setEdit({ ...edit, model: value })}
          />
          <label className="text-xs font-medium">
            Next service/check
            <input
              className="field mt-1"
              type="date"
              value={edit.next_service_at}
              onChange={(event) => setEdit({ ...edit, next_service_at: event.target.value })}
            />
          </label>
          <label className="text-xs font-medium md:col-span-3">
            Standing notes
            <textarea
              className="field mt-1 min-h-20"
              value={edit.notes}
              onChange={(event) => setEdit({ ...edit, notes: event.target.value })}
              maxLength={4000}
            />
          </label>
          <div className="flex gap-2 md:col-span-3">
            <button
              className="btn-alert-solid flex-1 text-xs"
              disabled={busy}
              onClick={() => void saveDetails()}
            >
              <Save size={14} /> Save details
            </button>
            <button className="text-xs text-destructive" onClick={() => void retire()}>
              Retire asset
            </button>
          </div>
        </section>
      )}

      {scheduleOpen && canManage && (
        <section className="no-print surface grid gap-3 p-4 md:grid-cols-4">
          <div className="md:col-span-4">
            <h2 className="text-sm font-bold">Create recurring equipment check</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Operators see this check after scanning the QR. Completion remains in the immutable
              equipment history.
            </p>
          </div>
          <Field
            label="Check name"
            value={scheduleForm.name}
            set={(value) => setScheduleForm({ ...scheduleForm, name: value })}
            placeholder="Weekly seal inspection"
          />
          <label className="text-xs font-medium">
            Check type
            <select
              className="field mt-1"
              value={scheduleForm.event_type}
              onChange={(event) =>
                setScheduleForm({ ...scheduleForm, event_type: event.target.value })
              }
            >
              <option value="inspection">Inspection</option>
              <option value="maintenance">Maintenance</option>
              <option value="calibration">Calibration</option>
              <option value="cleaning">Deep clean</option>
              <option value="service">Service</option>
            </select>
          </label>
          <Field
            label="Repeat every (days)"
            value={scheduleForm.frequency_days}
            set={(value) => setScheduleForm({ ...scheduleForm, frequency_days: value })}
          />
          <label className="text-xs font-medium">
            First due
            <input
              className="field mt-1"
              type="date"
              value={scheduleForm.next_due_at}
              onChange={(event) =>
                setScheduleForm({ ...scheduleForm, next_due_at: event.target.value })
              }
            />
          </label>
          <Field
            label="Reading unit"
            value={scheduleForm.measured_unit}
            set={(value) => setScheduleForm({ ...scheduleForm, measured_unit: value })}
            placeholder="°C, ppm, bar…"
          />
          <Field
            label="Minimum"
            value={scheduleForm.minimum_value}
            set={(value) => setScheduleForm({ ...scheduleForm, minimum_value: value })}
          />
          <Field
            label="Maximum"
            value={scheduleForm.maximum_value}
            set={(value) => setScheduleForm({ ...scheduleForm, maximum_value: value })}
          />
          <label className="text-xs font-medium md:col-span-4">
            Instructions
            <textarea
              className="field mt-1 min-h-20"
              value={scheduleForm.instructions}
              onChange={(event) =>
                setScheduleForm({ ...scheduleForm, instructions: event.target.value })
              }
              placeholder="What to inspect, how to take the reading and the safe result."
              maxLength={2000}
            />
          </label>
          <button
            className="btn-alert-solid text-xs md:col-span-4"
            disabled={busy}
            onClick={() => void createSchedule()}
          >
            <CalendarCheck size={14} /> Save recurring check
          </button>
        </section>
      )}

      <section className="no-print surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-bold">Recurring QR checks</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              The next actions for this exact item, ordered by due date.
            </p>
          </div>
          <CalendarCheck size={17} className="text-muted-foreground" />
        </div>
        {schedules.length === 0 ? (
          <p className="p-5 text-xs text-muted-foreground">
            No recurring checks yet. Managers can schedule calibration, cleaning, service or
            inspection work.
          </p>
        ) : (
          <div className="grid gap-3 p-3 md:grid-cols-2">
            {schedules.map((schedule) => {
              const overdue = new Date(schedule.next_due_at).getTime() < Date.now();
              return (
                <article key={schedule.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">{schedule.name}</div>
                      <div
                        className={`mt-1 text-xs font-semibold ${overdue ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {overdue ? "Overdue" : "Due"}{" "}
                        {new Date(schedule.next_due_at).toLocaleDateString("en-GB")}
                        {` · every ${schedule.frequency_days} days`}
                      </div>
                    </div>
                    {canRecord && !asset.retired_at && (
                      <button
                        className="btn-alert-solid shrink-0 text-xs"
                        onClick={() => beginScheduledCheck(schedule)}
                      >
                        Start check
                      </button>
                    )}
                  </div>
                  {schedule.instructions && (
                    <p className="mt-3 text-xs text-muted-foreground">{schedule.instructions}</p>
                  )}
                  {(schedule.measured_unit ||
                    schedule.minimum_value !== null ||
                    schedule.maximum_value !== null) && (
                    <p className="mt-2 text-xs">
                      Reading: {schedule.minimum_value ?? "—"}–{schedule.maximum_value ?? "—"}{" "}
                      {schedule.measured_unit}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {eventOpen && canRecord && (
        <section className="no-print surface grid gap-3 p-4 md:grid-cols-4">
          <label className="text-xs font-medium">
            Record type
            <select
              className="field mt-1"
              value={form.event_type}
              disabled={Boolean(form.schedule_id)}
              onChange={(event) => setForm({ ...form, event_type: event.target.value })}
            >
              <option value="inspection">Inspection/check</option>
              <option value="maintenance">Maintenance</option>
              <option value="repair">Repair</option>
              <option value="calibration">Calibration</option>
              <option value="cleaning">Deep clean</option>
              <option value="issue">Issue/fault</option>
              <option value="movement">Location change</option>
              <option value="service">External service</option>
            </select>
          </label>
          <label className="text-xs font-medium">
            Outcome
            <select
              className="field mt-1"
              value={form.outcome}
              onChange={(event) => setForm({ ...form, outcome: event.target.value })}
            >
              <option value="pass">Pass</option>
              <option value="completed">Completed</option>
              <option value="monitoring">Monitor</option>
              <option value="fail">Fail</option>
              <option value="open">Open issue</option>
            </select>
          </label>
          <label className="text-xs font-medium md:col-span-2">
            Title
            <input
              className="field mt-1"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Door seal inspected"
              maxLength={160}
            />
          </label>
          <label className="text-xs font-medium">
            Reading
            <input
              className="field mt-1"
              type="text"
              inputMode="decimal"
              value={form.measured_value}
              onChange={(event) => setForm({ ...form, measured_value: event.target.value })}
              placeholder="Optional"
            />
          </label>
          <Field
            label="Unit"
            readOnly={Boolean(selectedSchedule?.measured_unit)}
            value={form.measured_unit}
            set={(value) => setForm({ ...form, measured_unit: value })}
            placeholder="°C, bar, ppm…"
          />
          <label className="text-xs font-medium">
            Next due
            <input
              className="field mt-1"
              type="date"
              value={form.next_due_at}
              onChange={(event) => setForm({ ...form, next_due_at: event.target.value })}
            />
          </label>
          <div />
          <label className="text-xs font-medium md:col-span-4">
            Details and action taken
            <textarea
              className="field mt-1 min-h-24"
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              maxLength={4000}
              placeholder="What was checked, found and done?"
            />
          </label>
          {needsCorrectiveAction && (
            <label className="text-xs font-medium md:col-span-4">
              Corrective action (required)
              {readingOutsideRange && (
                <span className="ml-2 text-destructive">Reading is outside the safe range.</span>
              )}
              <textarea
                className="field mt-1 min-h-20 border-destructive"
                value={form.corrective_action}
                onChange={(event) => setForm({ ...form, corrective_action: event.target.value })}
                maxLength={4000}
                placeholder="What was made safe, who was informed and what happens next?"
              />
            </label>
          )}
          <button
            className="btn-alert-solid text-xs md:col-span-4"
            disabled={busy}
            onClick={() => void addEvent()}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Save
            timestamped record
          </button>
        </section>
      )}

      <section className="no-print surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-bold">Recent equipment history</h2>
            <p className="text-xs text-muted-foreground">
              Up to 250 recent records. Saved evidence is append-only; older records may exist.
            </p>
          </div>
          <History size={16} className="text-muted-foreground" />
        </div>
        {timeline.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No checks or maintenance recorded yet.
          </div>
        ) : (
          <ol className="divide-y divide-border">
            {timeline.map((event) => (
              <li
                key={event.id}
                className="grid gap-2 px-4 py-3 text-xs md:grid-cols-[120px_1fr_auto]"
              >
                <div>
                  <span
                    className={`font-bold uppercase ${["fail", "open"].includes(event.outcome) ? "text-destructive" : "text-success"}`}
                  >
                    {event.outcome}
                  </span>
                  <div className="mt-1 text-xs capitalize text-muted-foreground">
                    {event.event_type}
                  </div>
                </div>
                <div>
                  <div className="font-semibold">{event.title}</div>
                  {event.notes && (
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{event.notes}</p>
                  )}
                  {event.corrective_action && (
                    <p className="mt-2 rounded-md bg-destructive/10 p-2 text-destructive">
                      <strong>Corrective action:</strong> {event.corrective_action}
                    </p>
                  )}
                  {event.measured_value !== null && (
                    <p className="mt-1 font-mono">
                      {event.measured_value} {event.measured_unit}
                    </p>
                  )}
                  {event.scan_recorded_at && (
                    <p className="mt-2 rounded-md bg-secondary/70 p-2 text-xs text-muted-foreground">
                      QR identified {assetEvidenceTime(event.scan_recorded_at)}
                      {" · "}
                      {assetEvidenceLocation(
                        event.scan_latitude,
                        event.scan_longitude,
                        event.scan_accuracy_metres,
                      )}
                    </p>
                  )}
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <div>{assetEvidenceTime(event.recorded_at)}</div>
                  <div className="mt-1">{event.recorded_by_name}</div>
                  {event.next_due_at && (
                    <div className="mt-1">
                      Next: {new Date(event.next_due_at).toLocaleDateString("en-GB")}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="asset-label-sheet">
        <article className="asset-label">
          <img src={qr} alt="" />
          <div>
            <strong>Haccora</strong>
            <h2>{asset.name}</h2>
            <p>{asset.asset_code}</p>
            <p>{asset.location || "Site equipment"}</p>
            <small>Scan to inspect, report or view history</small>
            <small className="font-mono">{asset.qr_token}</small>
          </div>
        </article>
      </section>
    </div>
  );
}

function Fact({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Clock }) {
  return (
    <div className="bg-card p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <Icon size={13} />
      </div>
      <div className="mt-2 text-sm font-bold capitalize">{value}</div>
    </div>
  );
}
function Field({
  label,
  value,
  set,
  placeholder,
  readOnly = false,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
}) {
  return (
    <label className="text-xs font-medium">
      {label}
      <input
        className="field mt-1"
        value={value}
        onChange={(event) => set(event.target.value)}
        placeholder={placeholder}
        readOnly={readOnly}
      />
    </label>
  );
}
