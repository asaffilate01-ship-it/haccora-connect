import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { operationalDate } from "@/lib/operational-day";
import { confirmsDeliveryWrite, validateDelivery } from "@/lib/goods-in-evidence";
import { ReceiptStockPosting } from "@/components/ReceiptStockPosting";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/haccora-client";
import { Truck, PlusCircle, Loader2, CheckCircle2, XCircle, PackageCheck } from "lucide-react";

export const Route = createFileRoute("/app/goodsin")({ component: GoodsInPage });

interface Row {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  supplier: string;
  product: string;
  batch_lot: string | null;
  quantity: number | null;
  unit: string | null;
  delivery_temp_c: number | null;
  temp_ok: boolean | null;
  packaging_ok: boolean | null;
  condition_ok: boolean | null;
  allergen_label_ok: boolean | null;
  best_before: string | null;
  use_by: string | null;
  delivery_reference: string | null;
  corrective_action: string | null;
  status: "accepted" | "rejected" | "partial";
  stock_posting_eligible?: boolean;
  notes: string | null;
  received_at: string;
}

const PAGE_SIZE = 50;
type DeliveryWrite = Database["public"]["Tables"]["goods_in_logs"]["Insert"] & { id: string };

function GoodsInPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select an authorised kitchen to review deliveries.</p>;
  }
  const canWrite =
    user.role !== "inspector" && can(user.role, "purchasing.receive", user.actionPermissions);
  return (
    <SiteGoodsIn
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}:${canWrite}`}
      organizationId={user.organizationId}
      locationId={user.locationId}
      userId={user.id}
      canWrite={canWrite}
      canPostStock={canWrite && ["owner", "manager", "chef"].includes(user.role)}
      canReviewBatches={canAccess(user.role, "recalls", user.inspectorScopes)}
    />
  );
}

function SiteGoodsIn({
  organizationId,
  locationId,
  userId,
  canWrite,
  canPostStock,
  canReviewBatches,
}: {
  organizationId: string;
  locationId: string;
  userId: string;
  canWrite: boolean;
  canPostStock: boolean;
  canReviewBatches: boolean;
}) {
  const [items, setItems] = useState<Row[]>([]);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<DeliveryWrite | null>(null);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [loadedPage, setLoadedPage] = useState(-1);
  const [notice, setNotice] = useState("");
  const requestId = useRef(0);
  const mounted = useRef(false);
  const writeLock = useRef(false);
  const ready = !loading && !loadError && loadedPage === page;
  const offset = page * PAGE_SIZE;
  const [f, setF] = useState({
    supplier: "",
    product: "",
    batch_lot: "",
    quantity: "",
    unit: "kg",
    delivery_temp_c: "",
    best_before: "",
    use_by: "",
    delivery_reference: "",
    packaging_ok: false,
    condition_ok: false,
    allergen_label_ok: false,
    corrective_action: "",
    notes: "",
  });

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setLoadedPage(-1);
    setItems([]);
    try {
      const result = await supabase
        .from("goods_in_logs")
        .select("*", { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .order("received_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);
      if (request !== requestId.current) return;
      if (result.status === 416 && page > 0) {
        setPage(0);
        return;
      }
      if (
        result.error ||
        !result.data ||
        result.count === null ||
        !Number.isSafeInteger(result.count) ||
        result.count < 0 ||
        result.data.length !== Math.max(0, Math.min(PAGE_SIZE, result.count - offset)) ||
        result.data.some(
          (row) =>
            row.organization_id !== organizationId ||
            row.location_id !== locationId ||
            !["accepted", "rejected", "partial"].includes(row.status) ||
            !Number.isFinite(Date.parse(row.received_at)),
        ) ||
        new Set(result.data.map((row) => row.id)).size !== result.data.length
      ) {
        throw new Error("Delivery records unavailable");
      }
      if (page > 0 && offset >= result.count) {
        setPage(0);
        return;
      }
      setItems(result.data as Row[]);
      setTotal(result.count);
      setLoadedPage(page);
    } catch {
      if (request === requestId.current) setLoadError(true);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, offset, page]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    void load();
    const refresh = () => {
      if (!writeLock.current) void load();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      requestId.current += 1;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [load]);

  const submit = async (status: Row["status"]) => {
    if (!canWrite || !ready || writeLock.current || (pending && pending.status !== status)) return;
    setErr(null);
    setNotice("");
    let values = pending;
    if (!values) {
      const validation = validateDelivery(f, status, operationalDate(new Date(), "Europe/London"));
      if (!validation.ok) {
        setErr(validation.error);
        return;
      }
      values = {
        id: crypto.randomUUID(),
        organization_id: organizationId,
        location_id: locationId,
        user_id: userId,
        supplier: f.supplier.trim(),
        product: f.product.trim(),
        batch_lot: f.batch_lot.trim() || null,
        quantity: validation.quantity,
        unit: f.unit.trim() || null,
        delivery_temp_c: validation.temperature,
        temp_ok: validation.tempOk,
        packaging_ok: f.packaging_ok,
        condition_ok: f.condition_ok,
        allergen_label_ok: f.allergen_label_ok,
        best_before: f.best_before || null,
        use_by: f.use_by || null,
        delivery_reference: f.delivery_reference.trim() || null,
        corrective_action: validation.correctiveAction,
        status,
        notes: f.notes.trim() || null,
      };
      setPending(values);
    }
    writeLock.current = true;
    setBusy(true);
    try {
      // Resolve an uncertain prior write before creating new evidence. An accepted receipt
      // must not be newly inserted after its use-by date has passed during a retry.
      const expiredRetry =
        pending !== null &&
        values.status === "accepted" &&
        !!values.use_by &&
        values.use_by < operationalDate(new Date(), "Europe/London");
      const result = expiredRetry
        ? { data: null, error: true }
        : await supabase.from("goods_in_logs").insert(values).select("*").maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const previous = await supabase
          .from("goods_in_logs")
          .select("*")
          .eq("id", values.id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("user_id", userId)
          .maybeSingle();
        if (previous.error) throw previous.error;
        saved = previous.data;
      }
      if (!confirmsDeliveryWrite(saved, values)) {
        if (expiredRetry) {
          throw new Error(
            "Use-by date passed before an accepted receipt could be confirmed. Review the prior save; do not retry acceptance.",
          );
        }
        throw new Error("Save not confirmed");
      }
      if (!mounted.current) return;
      setPending(null);
      setF({
        supplier: "",
        product: "",
        batch_lot: "",
        quantity: "",
        unit: "kg",
        delivery_temp_c: "",
        best_before: "",
        use_by: "",
        delivery_reference: "",
        packaging_ok: false,
        condition_ok: false,
        allergen_label_ok: false,
        corrective_action: "",
        notes: "",
      });
      setOpen(false);
      setNotice("Delivery evidence saved. No inventory adjustment has been made.");
    } catch (e) {
      if (mounted.current) {
        setErr(
          e instanceof Error && e.message.startsWith("Use-by date passed")
            ? e.message
            : "Save not confirmed. Retry the same evidence or review the register before starting another.",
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

  const accepted = items.filter((i) => i.status === "accepted").length;
  const rejected = items.filter((i) => i.status === "rejected" || i.status === "partial").length;

  return (
    <div className="p-6 md:p-10 space-y-8">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="eyebrow">Traceability</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Goods-in inspection</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Record supplier, batch, condition, date and corrective-action evidence at the point of
            delivery.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Refresh
          </button>
          {canWrite && (
            <button
              onClick={() => setOpen(true)}
              disabled={!ready || busy || open}
              className="btn-alert-solid min-h-11 text-sm"
            >
              <PlusCircle size={16} className="inline mr-1.5" /> Log delivery
            </button>
          )}
        </div>
      </div>

      {canReviewBatches && (
        <Link to="/app/traceability" className="text-sm font-semibold underline underline-offset-4">
          Review batch traceability
        </Link>
      )}
      {!canWrite && (
        <p className="surface p-3 text-sm">Delivery review is read-only for your role.</p>
      )}
      <div className="grid md:grid-cols-3 gap-4">
        <Kpi label="Accepted on this page" value={ready ? accepted : null} tone="ok" />
        <Kpi
          label="Rejected / partial on this page"
          value={ready ? rejected : null}
          tone="danger"
        />
        <Kpi label="Total visible at this kitchen" value={ready ? total : null} tone="neutral" />
      </div>
      {notice && (
        <p role="status" className="surface p-3 text-sm">
          {notice}
        </p>
      )}

      {err && (
        <div className="rounded-lg bg-destructive/10 text-destructive text-sm px-3 py-2">{err}</div>
      )}

      {open && canWrite && (
        <div className="surface p-5 grid md:grid-cols-4 gap-3">
          <p className="md:col-span-4 text-xs text-muted-foreground">
            Confirm each check against the approved product-specific acceptance method. The current
            temperature guard is 8 °C; it is not a universal limit. Leave temperature blank only if
            the method does not require a measurement.
          </p>
          <fieldset disabled={busy || pending !== null} className="contents">
            <input
              value={f.delivery_reference}
              onChange={(e) => setF({ ...f, delivery_reference: e.target.value })}
              placeholder="Delivery note reference"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.supplier}
              onChange={(e) => setF({ ...f, supplier: e.target.value })}
              placeholder={"Supplier"}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.product}
              onChange={(e) => setF({ ...f, product: e.target.value })}
              placeholder={"Product"}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.batch_lot}
              onChange={(e) => setF({ ...f, batch_lot: e.target.value })}
              placeholder={"Batch / Lot"}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.best_before}
              onChange={(e) => setF({ ...f, best_before: e.target.value })}
              type="date"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.use_by}
              onChange={(e) => setF({ ...f, use_by: e.target.value })}
              type="date"
              aria-label="Use-by date"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.quantity}
              onChange={(e) => setF({ ...f, quantity: e.target.value })}
              placeholder={"Qty"}
              type="number"
              step="0.01"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <div className="md:col-span-4 grid gap-2 sm:grid-cols-3">
              {(
                [
                  ["packaging_ok", "Packaging intact"],
                  ["condition_ok", "Condition acceptable"],
                  ["allergen_label_ok", "Allergen information present"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-semibold"
                >
                  <input
                    type="checkbox"
                    checked={f[key]}
                    onChange={(e) => setF({ ...f, [key]: e.target.checked })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <input
              value={f.corrective_action}
              onChange={(e) => setF({ ...f, corrective_action: e.target.value })}
              placeholder="Corrective action for rejected goods"
              className="md:col-span-4 rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.unit}
              onChange={(e) => setF({ ...f, unit: e.target.value })}
              placeholder={"Unit"}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.delivery_temp_c}
              onChange={(e) => setF({ ...f, delivery_temp_c: e.target.value })}
              placeholder={"Delivery temp °C"}
              type="number"
              step="0.1"
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
            <input
              value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })}
              placeholder={"Note"}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
          </fieldset>
          <div className="md:col-span-4 flex flex-wrap gap-2">
            <button
              onClick={() => void submit("accepted")}
              disabled={!ready || busy || (pending !== null && pending.status !== "accepted")}
              className="btn-alert-solid text-sm inline-flex items-center gap-2"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              <CheckCircle2 size={14} />
              {pending?.status === "accepted" ? "Retry acceptance" : "Accept"}
            </button>
            <button
              onClick={() => void submit("rejected")}
              disabled={!ready || busy || (pending !== null && pending.status !== "rejected")}
              className="text-sm rounded-full border border-destructive text-destructive px-4 py-2 inline-flex items-center gap-2 hover:bg-destructive/10"
            >
              <XCircle size={14} />
              {pending?.status === "rejected" ? "Retry rejection" : "Reject"}
            </button>
            <button
              className="btn-secondary min-h-11 px-3 text-sm"
              disabled={busy}
              onClick={() => {
                if (
                  pending &&
                  !window.confirm(
                    "Review the previous save in the register before creating another.",
                  )
                )
                  return;
                setPending(null);
                setOpen(false);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="inline animate-spin mr-2" />
            {"Loading…"}
          </div>
        ) : !ready ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            Delivery evidence unavailable. Refresh before relying on this register.
          </p>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {"No deliveries logged yet."}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((i) => (
              <li key={i.id} className="p-5 flex items-start gap-4">
                <span
                  className={`h-10 w-10 rounded-xl grid place-items-center shrink-0 ${i.status === "accepted" ? "bg-success/15 text-success" : i.status === "rejected" ? "bg-[color:var(--color-alert-red)]/15 text-[color:var(--color-alert-red)]" : "bg-amber-500/15 text-amber-700"}`}
                >
                  {i.status === "accepted" ? (
                    <PackageCheck size={18} />
                  ) : i.status === "rejected" ? (
                    <XCircle size={18} />
                  ) : (
                    <Truck size={18} />
                  )}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-lg">
                    {i.product}{" "}
                    <span className="text-muted-foreground text-sm">· {i.supplier}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {i.batch_lot && (
                      <span>
                        Lot: <b className="text-foreground">{i.batch_lot}</b>
                      </span>
                    )}
                    {i.quantity != null && (
                      <span>
                        {i.quantity} {i.unit ?? ""}
                      </span>
                    )}
                    {i.delivery_temp_c != null && (
                      <span
                        className={
                          i.temp_ok === false
                            ? "text-[color:var(--color-alert-red)] font-semibold"
                            : ""
                        }
                      >
                        {i.delivery_temp_c} °C
                      </span>
                    )}
                    {i.best_before && <span>Best before: {i.best_before}</span>}
                    {i.use_by && <span>Use by: {i.use_by}</span>}
                    {i.delivery_reference && <span>Ref: {i.delivery_reference}</span>}
                    <span>{i.status}</span>
                    <span>
                      {new Date(i.received_at).toLocaleString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                    </span>
                  </div>
                  {i.corrective_action && (
                    <p className="mt-1 text-xs text-destructive">
                      Corrective action: {i.corrective_action}
                    </p>
                  )}
                  {i.notes && <div className="text-xs text-muted-foreground mt-1">{i.notes}</div>}
                  {canPostStock && i.status === "accepted" && postingId !== i.id && (
                    <button
                      className="btn-secondary mt-3 min-h-11 px-3 text-sm"
                      onClick={() => setPostingId(i.id)}
                    >
                      Review stock posting
                    </button>
                  )}
                  {canPostStock && i.status === "accepted" && postingId === i.id && (
                    <ReceiptStockPosting
                      key={`${organizationId}:${locationId}:${i.id}`}
                      receipt={i}
                      onClose={() => setPostingId(null)}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {ready && total > PAGE_SIZE && (
        <nav
          className="flex items-center justify-between gap-2 text-sm"
          aria-label="Delivery pages"
        >
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={page === 0 || busy}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {Math.ceil(total / PAGE_SIZE)}
          </span>
          <button
            className="btn-secondary min-h-11 px-3"
            disabled={offset + PAGE_SIZE >= total || busy}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </nav>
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
  tone: "ok" | "danger" | "neutral";
}) {
  const cls =
    tone === "danger"
      ? "text-[color:var(--color-alert-red)]"
      : tone === "ok"
        ? "text-success"
        : "text-foreground";
  return (
    <div className="surface p-5">
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={`font-display text-4xl mt-2 ${cls}`}>{value ?? "—"}</div>
    </div>
  );
}
