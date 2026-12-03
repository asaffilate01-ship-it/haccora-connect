import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDate } from "@/lib/operational-day";
import {
  EXPIRY_PAGE_SIZE,
  confirmsExpiryWrite,
  expiryBand,
  expiryDays,
  expiryQuantity,
  validExpiryCount,
  validExpiryDate,
  verifyExpiryPage,
  type ExpiryFilter,
  type ExpiryRow,
  type ExpiryScope,
} from "@/lib/expiry-evidence";
import { CalendarClock, Package, AlertTriangle, CheckCircle2, Plus, Loader2 } from "lucide-react";

export const Route = createFileRoute("/app/expiry")({ component: ExpiryPage });

const fields =
  "id,user_id,organization_id,location_id,name,location,batch,qty,unit,expires_on,status";
const emptyForm = { name: "", location: "", batch: "", qty: "", unit: "kg", expires_on: "" };
const bands = ["expired", "soon", "ok"] as const;
type Band = (typeof bands)[number];
type Counts = Record<Band, number>;
type Workspace = ExpiryScope & { userId: string; readOnly: boolean };

function ExpiryPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select an authorised kitchen to review use-by dates.</p>;
  }
  return (
    <SiteExpiry
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}`}
      userId={user.id}
      organizationId={user.organizationId}
      locationId={user.locationId}
      readOnly={user.role === "inspector"}
    />
  );
}

function SiteExpiry({ userId, organizationId, locationId, readOnly }: Workspace) {
  const [rows, setRows] = useState<ExpiryRow[]>([]);
  const [day, setDay] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [tab, setTab] = useState<ExpiryFilter>("all");
  const [page, setPage] = useState(0);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const requestId = useRef(0);
  const writeLock = useRef(false);
  const mounted = useRef(false);
  const key = `${day}:${tab}:${page}`;
  const ready = !loading && !loadError && loadedKey === key;
  const offset = page * EXPIRY_PAGE_SIZE;
  const scope = { organizationId, locationId };

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError("");
    setLoadedKey("");
    setRows([]);
    setCounts(null);
    try {
      const through = new Date(Date.parse(day + "T00:00:00Z") + 3 * 86400000)
        .toISOString()
        .slice(0, 10);
      const countFor = (band: Band) => {
        const query = supabase
          .from("expiry_items")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("status", "active");
        if (band === "expired") return query.lt("expires_on", day);
        if (band === "soon") return query.gte("expires_on", day).lte("expires_on", through);
        return query.gt("expires_on", through);
      };
      let list = supabase
        .from("expiry_items")
        .select(fields, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("status", "active");
      if (tab === "expired") list = list.lt("expires_on", day);
      if (tab === "soon") list = list.gte("expires_on", day).lte("expires_on", through);
      if (tab === "ok") list = list.gt("expires_on", through);
      const [result, expired, soon, ok] = await Promise.all([
        list
          .order("expires_on")
          .order("id")
          .range(offset, offset + EXPIRY_PAGE_SIZE - 1),
        countFor("expired"),
        countFor("soon"),
        countFor("ok"),
      ]);
      if (request !== requestId.current) return;
      if (result.status === 416 && page > 0) {
        setPage(0);
        return;
      }
      if (
        result.error ||
        expired.error ||
        soon.error ||
        ok.error ||
        !validExpiryCount(result.count) ||
        !validExpiryCount(expired.count) ||
        !validExpiryCount(soon.count) ||
        !validExpiryCount(ok.count)
      ) {
        throw new Error("Expiry counts unavailable");
      }
      const nextCounts = { expired: expired.count, soon: soon.count, ok: ok.count };
      const expected = tab === "all" ? expired.count + soon.count + ok.count : nextCounts[tab];
      if (result.count !== expected) throw new Error("Expiry counts changed during refresh");
      if (page > 0 && offset >= result.count) {
        setPage(Math.max(0, Math.ceil(result.count / EXPIRY_PAGE_SIZE) - 1));
        return;
      }
      setRows(
        verifyExpiryPage(result.data, result.count, { organizationId, locationId }, tab, day, page),
      );
      setCounts(nextCounts);
      setTotal(result.count);
      setLoadedKey(key);
    } catch {
      if (request === requestId.current) {
        setLoadError("Expiry evidence unavailable or changed. Refresh before relying on it.");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, day, tab, page, offset, key]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);
  useEffect(() => {
    const checkDay = () => {
      const next = operationalDate(new Date(), "Europe/London");
      if (next !== day) {
        setDay(next);
        setPage(0);
      }
    };
    const refresh = () => {
      checkDay();
      if (!writeLock.current && operationalDate(new Date(), "Europe/London") === day) void load();
    };
    const timer = window.setInterval(checkDay, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [day, load]);

  const quantity = expiryQuantity(form.qty);
  const validForm =
    !!form.name.trim() && validExpiryDate(form.expires_on) && quantity !== undefined;
  const add = async () => {
    if (readOnly || !ready || writeLock.current || !validForm || quantity === undefined) return;
    writeLock.current = true;
    setBusy(true);
    setNotice("");
    const id = pendingId ?? crypto.randomUUID();
    setPendingId(id);
    const values = {
      id,
      user_id: userId,
      organization_id: organizationId,
      location_id: locationId,
      name: form.name.trim(),
      location: form.location.trim() || null,
      batch: form.batch.trim() || null,
      qty: quantity,
      unit: form.unit.trim() || null,
      expires_on: form.expires_on,
      status: "active",
    };
    try {
      const result = await supabase
        .from("expiry_items")
        .insert(values)
        .select(fields)
        .maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const existing = await supabase
          .from("expiry_items")
          .select(fields)
          .eq("id", id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("user_id", userId)
          .maybeSingle();
        if (existing.error) throw existing.error;
        saved = existing.data;
      }
      if (
        !confirmsExpiryWrite(saved, id, scope, "active") ||
        !saved ||
        Object.entries(values).some(
          ([field, value]) => saved[field as keyof typeof saved] !== value,
        )
      ) {
        throw new Error("Expiry save not confirmed");
      }
      if (mounted.current) {
        setPendingId(null);
        setForm(emptyForm);
        setOpen(false);
        setNotice("Use-by record saved.");
      }
    } catch {
      if (mounted.current) {
        setNotice(
          "Save not confirmed. Refresh and retry the same entry; do not create a duplicate.",
        );
      }
    } finally {
      if (mounted.current) {
        await load();
        setBusy(false);
      }
      writeLock.current = false;
    }
  };

  const archive = async (row: ExpiryRow) => {
    if (readOnly || !ready || writeLock.current || !rows.some((item) => item.id === row.id)) return;
    if (
      !window.confirm(
        "Archive this use-by record? Confirm physical stock has been checked separately.",
      )
    )
      return;
    writeLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await supabase
        .from("expiry_items")
        .update({ status: "removed" })
        .eq("id", row.id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("status", "active")
        .select("id,organization_id,location_id,status")
        .maybeSingle();
      if (result.error || !confirmsExpiryWrite(result.data, row.id, scope, "removed")) {
        throw new Error("Archive not confirmed");
      }
      if (mounted.current) setNotice("Record archived. This does not confirm physical disposal.");
    } catch {
      if (mounted.current) setNotice("Archive not confirmed. Review the refreshed register.");
    } finally {
      if (mounted.current) {
        await load();
        setBusy(false);
      }
      writeLock.current = false;
    }
  };

  return (
    <div className="space-y-6 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">Traceability</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Use-by & batches</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Selected kitchen · UK operating date {day}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Review dates against physical stock. Food past its use-by date must not be served.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={loading || busy}
            onClick={() => void load()}
          >
            Refresh
          </button>
          {!readOnly && (
            <button
              className="btn-alert-solid inline-flex min-h-11 items-center gap-2 text-sm"
              disabled={!ready || busy}
              onClick={() => setOpen(true)}
            >
              <Plus size={16} /> New item
            </button>
          )}
        </div>
      </div>
      {readOnly && <p className="surface p-3 text-sm">Inspection access is read-only.</p>}
      {notice && (
        <p role="status" className="surface p-3 text-sm">
          {notice}
        </p>
      )}
      {open && !readOnly && (
        <div className="surface grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["name", "Food / item", "text"],
              ["location", "Storage area", "text"],
              ["batch", "Batch / lot", "text"],
              ["qty", "Quantity (optional)", "text"],
              ["unit", "Unit", "text"],
              ["expires_on", "Use-by date", "date"],
            ] as const
          ).map(([field, label, type]) => (
            <label key={field} className="grid gap-1 text-sm font-medium">
              {label}
              <input
                type={type}
                inputMode={field === "qty" ? "decimal" : undefined}
                maxLength={field === "name" ? 160 : 120}
                disabled={busy || pendingId !== null}
                value={form[field]}
                onChange={(e) => setForm((current) => ({ ...current, [field]: e.target.value }))}
                className="min-h-11 rounded-lg border border-border bg-card px-3 py-2 text-sm"
              />
            </label>
          ))}
          {quantity === undefined && (
            <p role="alert" className="text-sm text-destructive">
              Enter a positive decimal quantity.
            </p>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={busy || !ready || !validForm}
              onClick={() => void add()}
            >
              {busy ? "Saving…" : pendingId ? "Retry same entry" : "Save record"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => {
                if (
                  pendingId &&
                  !window.confirm(
                    "Check the refreshed register for the previous save before starting a new entry.",
                  )
                )
                  return;
                setPendingId(null);
                setForm(emptyForm);
                setOpen(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Tile
          tone="critical"
          icon={AlertTriangle}
          value={ready ? counts?.expired : undefined}
          label="Expired"
        />
        <Tile
          tone="warning"
          icon={CalendarClock}
          value={ready ? counts?.soon : undefined}
          label="Due today or in 3 days"
        />
        <Tile
          tone="ok"
          icon={CheckCircle2}
          value={ready ? counts?.ok : undefined}
          label="Later dates"
        />
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Use-by filters">
        {(["all", ...bands] as const).map((filter) => (
          <button
            key={filter}
            aria-pressed={tab === filter}
            disabled={busy}
            onClick={() => {
              setPage(0);
              setTab(filter);
            }}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${tab === filter ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
          >
            {filter === "all"
              ? "All"
              : filter === "expired"
                ? "Expired"
                : filter === "soon"
                  ? "Due soon"
                  : "Later"}
          </button>
        ))}
      </div>
      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="mr-2 inline animate-spin" /> Loading…
          </div>
        ) : !ready ? (
          <div role="alert" className="p-6 text-sm text-destructive">
            {loadError || "Refresh to verify this register."}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No matching active records for this kitchen. Check physical stock separately.
          </div>
        ) : (
          <div className="divide-y divide-border">
            <p className="p-3 text-xs text-muted-foreground">
              Showing {offset + 1}–{offset + rows.length} of {total} matching active records.
            </p>
            {rows.map((row) => {
              const days = expiryDays(row.expires_on, day);
              const band = expiryBand(row.expires_on, day);
              return (
                <div
                  key={row.id}
                  className="grid grid-cols-1 items-center gap-3 px-5 py-4 md:grid-cols-12"
                >
                  <div className="flex items-center gap-3 md:col-span-4">
                    <Package size={18} className="shrink-0 text-primary" />
                    <div>
                      <div className="text-sm font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">
                        Batch: {row.batch ?? "Not recorded"}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs md:col-span-2">
                    {row.location ?? "Storage not recorded"}
                  </div>
                  <div className="text-xs md:col-span-2">
                    {row.qty === null ? "—" : `${row.qty} ${row.unit ?? ""}`}
                  </div>
                  <div className="text-xs md:col-span-2">
                    <div>{row.expires_on}</div>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2 py-1 font-semibold ${band === "expired" ? "bg-destructive/10 text-destructive" : band === "soon" ? "bg-amber-100 text-amber-800" : "bg-secondary text-muted-foreground"}`}
                    >
                      {days < 0
                        ? `Expired ${-days}d ago`
                        : days === 0
                          ? "Use by today"
                          : `In ${days}d`}
                    </span>
                  </div>
                  <div className="md:col-span-2 md:text-right">
                    {!readOnly && (
                      <button
                        className="btn-secondary min-h-11 px-3 text-sm"
                        disabled={busy}
                        onClick={() => void archive(row)}
                        aria-label={`Archive ${row.name}`}
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {ready && total > EXPIRY_PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-2" aria-label="Expiry pages">
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={busy || page === 0}
            onClick={() => setPage((current) => current - 1)}
          >
            Previous
          </button>
          <span className="text-sm">
            Page {page + 1} of {Math.ceil(total / EXPIRY_PAGE_SIZE)}
          </span>
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={busy || offset + EXPIRY_PAGE_SIZE >= total}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}

function Tile({
  tone,
  icon: Icon,
  value,
  label,
}: {
  tone: "critical" | "warning" | "ok";
  icon: typeof AlertTriangle;
  value: number | undefined;
  label: string;
}) {
  const cls =
    tone === "critical"
      ? "bg-destructive/10 text-destructive"
      : tone === "warning"
        ? "bg-amber-100 text-amber-800"
        : "bg-secondary text-muted-foreground";
  return (
    <div className="surface flex items-center gap-4 p-5">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${cls}`}>
        <Icon size={20} />
      </span>
      <div>
        <div className="font-display text-2xl leading-none">{value ?? "—"}</div>
        <div className="mt-1 text-xs text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}
