import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canAccess, useAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StockHistory } from "@/components/StockHistory";
import { StockMovementRegister } from "@/components/StockMovementRegister";
import { confirmStockWriteCapability } from "@/lib/stock-write-capability";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  STOCK_FETCH_SIZE,
  STOCK_MAX_ROWS,
  STOCK_PAGE_SIZE,
  confirmsStockWrite,
  parseStockQuantity,
  stockBand,
  stockShortfall,
  validStockCount,
  verifyStockPage,
  type StockRow,
  type StockScope,
} from "@/lib/stock-evidence";
import { Boxes, Loader2, Plus, Search } from "lucide-react";

export const Route = createFileRoute("/app/stock")({ component: StockPage });

const fields =
  "id,organization_id,location_id,created_by,name,category,supplier,qty,par,unit,updated_at";
const emptyForm = { name: "", category: "", supplier: "", qty: "", par: "", unit: "kg" };
type Filter = "all" | "attention" | "empty";
type Workspace = StockScope & {
  userId: string;
  canEdit: boolean;
  canReviewBatches: boolean;
  canReviewExpiry: boolean;
  canReviewReceipts: boolean;
};

function StockPage() {
  const { user } = useAuth();
  if (!user?.organizationId || !user.locationId) {
    return <p className="p-5 text-sm">Select an authorised kitchen to review its stock.</p>;
  }
  const canEdit =
    ["owner", "manager", "chef"].includes(user.role) &&
    can(user.role, "purchasing.receive", user.actionPermissions);
  return (
    <SiteStock
      key={`${user.id}:${user.organizationId}:${user.locationId}:${user.role}:${canEdit}`}
      userId={user.id}
      organizationId={user.organizationId}
      locationId={user.locationId}
      canEdit={canEdit}
      canReviewBatches={canAccess(user.role, "recalls", user.inspectorScopes)}
      canReviewExpiry={canAccess(user.role, "expiry", user.inspectorScopes)}
      canReviewReceipts={canAccess(user.role, "goodsin", user.inspectorScopes)}
    />
  );
}

function SiteStock({
  userId,
  organizationId,
  locationId,
  canEdit,
  canReviewBatches,
  canReviewExpiry,
  canReviewReceipts,
}: Workspace) {
  const [rows, setRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [counting, setCounting] = useState<StockRow | null>(null);
  const [history, setHistory] = useState<StockRow | null>(null);
  const [showMovements, setShowMovements] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [count, setCount] = useState("");
  const [target, setTarget] = useState<StockRow | null>(null);
  const [targetValue, setTargetValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [writeReady, setWriteReady] = useState(false);
  const mounted = useRef(false);
  const requestId = useRef(0);
  const writeLock = useRef(false);
  const ready = !loading && !error;
  const scope = { organizationId, locationId };

  const verifyWrite = useCallback(
    () =>
      confirmStockWriteCapability(
        { organizationId, locationId },
        () =>
          supabase.rpc("stock_site_access", {
            p_organization: organizationId,
            p_location: locationId,
            p_write: true,
          }),
        () =>
          supabase
            .from("stock_movements")
            .select("organization_id,location_id,balance_before,balance_after,unit_snapshot")
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .limit(1),
      ),
    [organizationId, locationId],
  );

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setLoading(true);
    setWriteReady(false);
    setError("");
    setRows([]);
    try {
      const all: StockRow[] = [];
      const seen = new Set<string>();
      let expected = 0;
      for (let offset = 0; offset === 0 || offset < expected; offset += STOCK_FETCH_SIZE) {
        const result = await supabase
          .from("stock_items")
          .select(fields, { count: "exact" })
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .order("name")
          .order("id")
          .range(offset, offset + STOCK_FETCH_SIZE - 1);
        if (request !== requestId.current) return;
        if (result.error || !validStockCount(result.count)) throw new Error("Stock unavailable");
        if (offset === 0) {
          expected = result.count;
          if (expected > STOCK_MAX_ROWS) {
            throw new Error("This kitchen exceeds the 5,000-item review limit.");
          }
        }
        all.push(
          ...verifyStockPage(
            result.data,
            result.count,
            expected,
            offset,
            { organizationId, locationId },
            seen,
          ),
        );
      }
      if (all.length !== expected) throw new Error("Stock evidence is incomplete");
      const writable = canEdit && (await verifyWrite());
      if (request === requestId.current) {
        setWriteReady(writable);
        setRows(all);
        setPage(0);
      }
    } catch (e) {
      if (request === requestId.current) {
        setError(
          e instanceof Error && e.message.includes("review limit")
            ? e.message
            : "Stock evidence unavailable or changed during refresh. Refresh before relying on it.",
        );
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [organizationId, locationId, canEdit, verifyWrite]);

  useEffect(() => {
    mounted.current = true;
    void load();
    const refresh = () => {
      if (!writeLock.current) void load();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      mounted.current = false;
      requestId.current += 1;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [load]);

  const summary = useMemo(
    () => ({
      items: rows.length,
      attention: rows.filter((row) => stockBand(row) !== "ok").length,
      empty: rows.filter((row) => stockBand(row) === "empty").length,
    }),
    [rows],
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const band = stockBand(row);
      return (
        (filter === "all" || (filter === "attention" ? band !== "ok" : band === "empty")) &&
        [row.name, row.category, row.supplier].some((v) => (v ?? "").toLowerCase().includes(query))
      );
    });
  }, [rows, search, filter]);
  const visible = filtered.slice(page * STOCK_PAGE_SIZE, (page + 1) * STOCK_PAGE_SIZE);

  const qty = parseStockQuantity(form.qty);
  const par = parseStockQuantity(form.par);
  const validForm = !!form.name.trim() && !!form.unit.trim() && qty !== null && par !== null;

  const finish = async () => {
    if (mounted.current) {
      await load();
      setHistoryVersion((value) => value + 1);
      setBusy(false);
    }
    writeLock.current = false;
  };

  const requireWrite = async () => {
    const allowed = await verifyWrite();
    if (!mounted.current) return false;
    if (!allowed) {
      setWriteReady(false);
      setNotice(
        "Stock changes paused: audited stock permissions or ledger schema could not be confirmed.",
      );
    }
    return allowed;
  };

  const saveItem = async () => {
    if (
      !canEdit ||
      !ready ||
      !writeReady ||
      writeLock.current ||
      !validForm ||
      qty === null ||
      par === null
    ) {
      return;
    }
    writeLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (!(await requireWrite())) return;
      const id = pendingId ?? crypto.randomUUID();
      setPendingId(id);
      const values = {
        id,
        organization_id: organizationId,
        location_id: locationId,
        created_by: userId,
        name: form.name.trim(),
        category: form.category.trim() || null,
        supplier: form.supplier.trim() || null,
        unit: form.unit.trim(),
        qty,
        par,
      };
      const result = await supabase.from("stock_items").insert(values).select(fields).maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const previous = await supabase
          .from("stock_items")
          .select(fields)
          .eq("id", id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("created_by", userId)
          .maybeSingle();
        if (previous.error) throw previous.error;
        saved = previous.data;
      }
      if (!confirmsStockWrite(saved, values, scope)) throw new Error("Save unconfirmed");
      if (mounted.current) {
        setPendingId(null);
        setForm(emptyForm);
        setFormOpen(false);
        setNotice("Stock item saved.");
      }
    } catch {
      if (mounted.current) {
        setNotice(
          "Save not confirmed. Refresh and retry the same item rather than creating another.",
        );
      }
    } finally {
      await finish();
    }
  };

  const counted = parseStockQuantity(count);
  const current = rows.find((row) => row.id === counting?.id);
  const unchanged =
    !!counting &&
    current?.updated_at === counting.updated_at &&
    current?.qty === counting.qty &&
    current?.unit === counting.unit &&
    current?.par === counting.par;
  const targetPar = parseStockQuantity(targetValue);
  const currentTarget = rows.find((row) => row.id === target?.id);
  const targetUnchanged =
    !!target &&
    currentTarget?.updated_at === target.updated_at &&
    currentTarget?.qty === target.qty &&
    currentTarget?.unit === target.unit &&
    currentTarget?.par === target.par;
  const saveTarget = async () => {
    if (
      !canEdit ||
      !ready ||
      !writeReady ||
      writeLock.current ||
      !target ||
      !targetUnchanged ||
      targetPar === null
    ) {
      return;
    }
    if (targetPar === target.par) {
      setTarget(null);
      setNotice("The replenishment target is unchanged.");
      return;
    }
    writeLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (!(await requireWrite())) return;
      const result = await supabase
        .from("stock_items")
        .update({ par: targetPar })
        .eq("id", target.id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("qty", target.qty)
        .eq("unit", target.unit)
        .eq("par", target.par)
        .eq("updated_at", target.updated_at)
        .select(fields)
        .maybeSingle();
      if (
        result.error ||
        !confirmsStockWrite(
          result.data,
          { id: target.id, qty: target.qty, unit: target.unit, par: targetPar },
          scope,
        )
      ) {
        throw new Error("Target update not confirmed");
      }
      if (mounted.current) {
        setTarget(null);
        setNotice("Replenishment target updated. No stock quantity or purchase order was changed.");
      }
    } catch {
      if (mounted.current) {
        setTarget(null);
        setNotice("Target update not confirmed. Review the refreshed item before retrying.");
      }
    } finally {
      await finish();
    }
  };

  const saveCount = async () => {
    if (
      !canEdit ||
      !ready ||
      !writeReady ||
      writeLock.current ||
      !counting ||
      !unchanged ||
      counted === null
    ) {
      return;
    }
    if (counted === counting.qty) {
      setCounting(null);
      setNotice("The physical count matches the recorded quantity. No adjustment was made.");
      return;
    }
    writeLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (!(await requireWrite())) return;
      const result = await supabase
        .from("stock_items")
        .update({ qty: counted })
        .eq("id", counting.id)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("qty", counting.qty)
        .eq("par", counting.par)
        .eq("unit", counting.unit)
        .eq("updated_at", counting.updated_at)
        .select(fields)
        .maybeSingle();
      if (
        result.error ||
        !confirmsStockWrite(
          result.data,
          { id: counting.id, qty: counted, unit: counting.unit, par: counting.par },
          scope,
        )
      ) {
        throw new Error("Count not confirmed");
      }
      if (mounted.current) {
        setCounting(null);
        setCount("");
        setNotice("Recorded quantity updated to the physical count.");
      }
    } catch {
      if (mounted.current) {
        setNotice("Quantity update not confirmed. Review the refreshed stock and count again.");
        setCounting(null);
        setCount("");
      }
    } finally {
      await finish();
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6 xl:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">Inventory · selected kitchen</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Stock & stocktake</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review physical quantities, replenishment targets and shortages.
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
          {canEdit && writeReady && (
            <button
              className="btn-alert-solid inline-flex min-h-11 items-center gap-2 text-sm"
              disabled={!ready || busy || formOpen || counting !== null || target !== null}
              onClick={() => setFormOpen(true)}
            >
              <Plus size={16} /> Add item
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          className="btn-secondary min-h-11 px-3 text-sm"
          aria-expanded={showMovements}
          onClick={() => setShowMovements((value) => !value)}
        >
          {showMovements ? "Hide movement register" : "Review stock movements"}
        </button>
        {canReviewExpiry && (
          <Link to="/app/expiry" className="font-semibold underline underline-offset-4">
            Use-by dates
          </Link>
        )}
        {canReviewBatches && (
          <Link to="/app/traceability" className="font-semibold underline underline-offset-4">
            Batch traceability
          </Link>
        )}
      </div>
      {!canEdit && <p className="surface p-3 text-sm">Stock review is read-only for your role.</p>}
      {canEdit && ready && !writeReady && (
        <p role="status" className="surface p-3 text-sm">
          Stock changes are paused: audited stock permissions or the movement ledger schema could
          not be confirmed. Read-only review remains available. Ask an administrator to verify the
          managed database and refresh.
        </p>
      )}
      {notice && (
        <p role="status" className="surface p-3 text-sm">
          {notice}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["Stock items", summary.items],
            ["Need replenishment", summary.attention],
            ["Zero or negative stock", summary.empty],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="surface p-5">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-2 font-display text-3xl">{ready ? value : "—"}</div>
          </div>
        ))}
      </div>
      {formOpen && canEdit && writeReady && (
        <section className="surface space-y-4 p-5" aria-label="New stock item">
          <h2 className="font-display text-xl">New stock item</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["name", "Item name"],
                ["category", "Category"],
                ["supplier", "Supplier"],
                ["qty", "On hand (required)"],
                ["unit", "Unit (required)"],
                ["par", "Par target (0 if not set)"],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="grid gap-1 text-sm font-medium">
                {label}
                <input
                  className="min-h-11 rounded-lg border border-border bg-card px-3 py-2"
                  value={form[field]}
                  inputMode={field === "qty" || field === "par" ? "decimal" : undefined}
                  maxLength={field === "unit" ? 20 : 160}
                  disabled={busy || pendingId !== null}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, [field]: event.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Enter non-negative quantities with no more than two decimal places.
          </p>
          <div className="flex gap-2">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={!ready || !validForm || busy}
              onClick={() => void saveItem()}
            >
              {busy ? "Saving…" : pendingId ? "Retry same item" : "Save item"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => {
                if (
                  pendingId &&
                  !window.confirm("Check whether the previous item was saved first.")
                ) {
                  return;
                }
                setFormOpen(false);
                setPendingId(null);
                setForm(emptyForm);
              }}
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      {counting && canEdit && writeReady && (
        <section className="surface space-y-3 p-5" aria-label="Record physical count">
          <h2 className="font-display text-xl">Count {counting.name}</h2>
          <p className="text-sm">
            Recorded: {counting.qty} {counting.unit}
          </p>
          <label className="grid max-w-xs gap-1 text-sm font-medium">
            Actual quantity ({counting.unit})
            <input
              className="min-h-11 rounded-lg border border-border bg-card px-3 py-2"
              inputMode="decimal"
              value={count}
              maxLength={14}
              disabled={busy}
              onChange={(event) => setCount(event.target.value)}
            />
          </label>
          {counted !== null && (
            <p className="text-sm">
              Difference: {Math.round((counted - counting.qty) * 100) / 100} {counting.unit}
            </p>
          )}
          {ready && !unchanged && (
            <p role="alert" className="text-sm text-destructive">
              The recorded item changed. Close this count and review the latest quantity.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            This updates the recorded balance. It is not a signed stocktake or a delivery, waste or
            transfer record.
          </p>
          <div className="flex gap-2">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={!ready || !unchanged || counted === null || busy}
              onClick={() => void saveCount()}
            >
              {busy ? "Saving…" : "Confirm count"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => setCounting(null)}
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      {target && canEdit && writeReady && (
        <section className="surface space-y-3 p-5" aria-label="Edit replenishment target">
          <h2 className="font-display text-xl">Par target · {target.name}</h2>
          <p className="text-sm">
            Current recorded target: {target.par > 0 ? `${target.par} ${target.unit}` : "Not set"}
          </p>
          <label className="grid max-w-xs gap-1 text-sm font-medium">
            New target ({target.unit})
            <input
              className="min-h-11 rounded-lg border border-border bg-card px-3 py-2"
              inputMode="decimal"
              value={targetValue}
              maxLength={14}
              disabled={busy}
              onChange={(event) => setTargetValue(event.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Enter zero to unset the target. Review supplier pack sizes, outstanding orders and
            demand separately. This only changes the recorded par level.
          </p>
          {ready && !targetUnchanged && (
            <p role="alert" className="text-sm text-destructive">
              The item changed. Close and review the current target.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-alert-solid min-h-11 px-4 text-sm"
              disabled={!ready || busy || !targetUnchanged || targetPar === null}
              onClick={() => void saveTarget()}
            >
              {busy ? "Saving…" : "Save target"}
            </button>
            <button
              className="btn-secondary min-h-11 px-4 text-sm"
              disabled={busy}
              onClick={() => setTarget(null)}
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      {showMovements && (
        <StockMovementRegister
          organizationId={organizationId}
          locationId={locationId}
          userId={userId}
          items={ready ? rows : []}
          stockReady={ready}
          canReviewReceipts={canReviewReceipts}
          refreshVersion={historyVersion}
          onClose={() => setShowMovements(false)}
        />
      )}
      {history && (
        <StockHistory
          key={`${organizationId}:${locationId}:${history.id}`}
          organizationId={organizationId}
          locationId={locationId}
          itemId={history.id}
          itemName={history.name}
          userId={userId}
          refreshVersion={historyVersion}
          onClose={() => setHistory(null)}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border px-3">
          <Search size={16} className="text-muted-foreground" />
          <input
            className="w-full bg-transparent text-sm outline-none"
            aria-label="Search stock"
            placeholder="Search item, category or supplier"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {(["all", "attention", "empty"] as const).map((value) => (
            <button
              key={value}
              aria-pressed={filter === value}
              className={`min-h-11 rounded-full border px-3 text-sm font-semibold ${filter === value ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              onClick={() => {
                setFilter(value);
                setPage(0);
              }}
            >
              {value === "all" ? "All" : value === "attention" ? "Replenish" : "No stock"}
            </button>
          ))}
        </div>
      </div>
      <div className="surface overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Loader2 size={16} className="mr-2 inline animate-spin" /> Checking stock…
          </div>
        ) : error ? (
          <p role="alert" className="p-6 text-sm text-destructive">
            {error}
          </p>
        ) : visible.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            No matching stock records in this kitchen. Check physical stock separately.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((row) => {
              const band = stockBand(row);
              const shortfall = stockShortfall(row);
              return (
                <li
                  key={row.id}
                  className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-center"
                >
                  <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
                    <Boxes size={18} className="shrink-0 text-muted-foreground" />
                    <div>
                      <div className="font-medium">{row.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {row.category || "Uncategorised"} · {row.supplier || "Supplier not set"}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm lg:col-span-2">
                    <div className="text-xs text-muted-foreground">On hand</div>
                    <span className={band === "empty" ? "font-bold text-destructive" : ""}>
                      {row.qty} {row.unit}
                    </span>
                  </div>
                  <div className="text-sm lg:col-span-2">
                    <div className="text-xs text-muted-foreground">Par target</div>
                    {row.par > 0 ? `${row.par} ${row.unit}` : "Not set"}
                    {canEdit && writeReady && (
                      <button
                        className="block min-h-11 text-xs font-semibold underline underline-offset-4"
                        disabled={busy || formOpen || counting !== null || target !== null}
                        aria-label={`Edit par target for ${row.name}`}
                        onClick={() => {
                          setTarget(row);
                          setTargetValue(String(row.par));
                        }}
                      >
                        Edit target
                      </button>
                    )}
                  </div>
                  <div className="text-sm lg:col-span-2">
                    {band === "empty" ? "No stock" : band === "below" ? "Below par" : "Available"}
                    {shortfall !== null && shortfall > 0 && (
                      <div className="text-xs font-semibold text-amber-700">
                        Short by {shortfall} {row.unit}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 lg:col-span-2 sm:col-span-2 lg:justify-end">
                    <button
                      className="btn-secondary min-h-11 px-3 text-sm"
                      aria-label={`View history for ${row.name}`}
                      onClick={() => setHistory(row)}
                    >
                      History
                    </button>
                    {canEdit && writeReady && (
                      <button
                        className="btn-secondary min-h-11 px-3 text-sm"
                        disabled={busy || formOpen || counting !== null || target !== null}
                        onClick={() => {
                          setCounting(row);
                          setCount("");
                        }}
                      >
                        Count stock
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            {filtered.length} matching items · page {page + 1} of{" "}
            {Math.max(1, Math.ceil(filtered.length / STOCK_PAGE_SIZE))}
          </span>
          <div className="flex gap-2">
            <button
              className="btn-secondary min-h-11 px-3"
              disabled={page === 0 || busy}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <button
              className="btn-secondary min-h-11 px-3"
              disabled={(page + 1) * STOCK_PAGE_SIZE >= filtered.length || busy}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
