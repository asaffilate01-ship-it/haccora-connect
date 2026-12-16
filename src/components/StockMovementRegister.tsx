import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import { verifyStockRow, type StockRow, type StockScope } from "@/lib/stock-evidence";
import {
  compareRecordedBalance,
  MOVEMENT_PAGE_SIZE,
  MOVEMENT_TYPES,
  receiptSources,
  reviewVisibleMovementContinuity,
  verifyMovement,
  verifyMovementPage,
  type MovementFilter,
  type MovementContinuity,
  type ReceiptSource,
  type StockMovement,
} from "@/lib/stock-movement-review";

const fields =
  "id,organization_id,location_id,stock_item_id,movement_type,quantity,balance_before,balance_after,unit_snapshot,recorded_at,recorded_by,reference_table,reference_id";
const stockFields =
  "id,organization_id,location_id,created_by,name,category,supplier,qty,par,unit,updated_at";
const labels = {
  receipt: "Receipt",
  adjustment: "Adjustment",
  usage: "Usage",
  waste: "Waste",
  transfer: "Transfer",
};
const comparisons = {
  match: "Latest movement agrees with the recorded balance",
  difference: "Recorded balance difference — review required",
  legacy: "Latest movement has no verified balance snapshot",
  missing: "No visible movement to compare",
  "unit-changed": "Recorded units differ — review required",
};

type Comparison = {
  stock: StockRow;
  latest: StockMovement | null;
  result: ReturnType<typeof compareRecordedBalance>;
};
type Review = {
  key: string;
  rows: StockMovement[];
  count: number;
  sources: Map<string, ReceiptSource>;
  sourceUnavailable: boolean;
  comparison: Comparison | null;
  comparisonUnavailable: boolean;
  continuity: MovementContinuity[] | null;
  from: string;
  to: string;
};
type Props = StockScope & {
  userId: string;
  items: StockRow[];
  stockReady: boolean;
  canReviewReceipts: boolean;
  refreshVersion: number;
  onClose: () => void;
};

const ukTime = (value: string) =>
  new Date(value).toLocaleString("en-GB", { timeZone: "Europe/London" });

export function StockMovementRegister({
  organizationId,
  locationId,
  userId,
  items,
  stockReady,
  canReviewReceipts,
  refreshVersion,
  onClose,
}: Props) {
  const [period, setPeriod] = useState(30);
  const [filter, setFilter] = useState<MovementFilter>("all");
  const [itemId, setItemId] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const generation = useRef(0);
  const key = `${period}:${filter}:${itemId}:${page}`;
  const offset = page * MOVEMENT_PAGE_SIZE;
  const ready = !loading && !error && review?.key === key;

  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    setReview(null);
    const scope = { organizationId, locationId, itemId: itemId || undefined };
    try {
      const now = new Date();
      const from = operationalDate(now, "Europe/London", 1 - period);
      const to = operationalDate(now, "Europe/London");
      const window = {
        start: operationalDay(new Date(from + "T12:00:00Z"), "Europe/London").start,
        end: operationalDay(now, "Europe/London").end,
      };
      let query = supabase
        .from("stock_movements")
        .select(fields, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .gte("recorded_at", window.start)
        .lt("recorded_at", window.end);
      if (filter !== "all") query = query.eq("movement_type", filter);
      if (itemId) query = query.eq("stock_item_id", itemId);
      const result = await query
        .order("recorded_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + MOVEMENT_PAGE_SIZE - 1);
      if (request !== generation.current) return;
      if (result.status === 416 && page > 0) {
        setPage(0);
        return;
      }
      if (result.error || result.count === null) {
        throw new Error("Movement ledger unavailable");
      }
      if (page > 0 && offset >= result.count) {
        setPage(0);
        return;
      }
      const rows = verifyMovementPage(result.data, result.count, scope, window, filter, page);
      const continuity =
        itemId && filter === "all" ? reviewVisibleMovementContinuity(rows, scope) : null;
      let sources = new Map<string, ReceiptSource>();
      let sourceUnavailable = false;
      const receiptIds = [
        ...new Set(
          rows
            .filter(
              (row) =>
                row.movement_type === "receipt" &&
                row.reference_table === "goods_in_logs" &&
                row.balance_after !== null,
            )
            .flatMap((row) => (row.reference_id ? [row.reference_id] : [])),
        ),
      ];
      if (canReviewReceipts && receiptIds.length) {
        try {
          const receipts = await supabase
            .from("goods_in_logs")
            .select(
              "id,organization_id,location_id,status,product,supplier,delivery_reference,batch_lot,quantity,unit",
            )
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .in("id", receiptIds);
          if (request !== generation.current) return;
          if (receipts.error) throw receipts.error;
          sources = receiptSources(receipts.data, rows, scope);
        } catch {
          sourceUnavailable = true;
        }
      }
      let comparison: Comparison | null = null;
      let comparisonUnavailable = false;
      if (itemId) {
        try {
          const [stock, latest] = await Promise.all([
            supabase
              .from("stock_items")
              .select(stockFields)
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .eq("id", itemId)
              .maybeSingle(),
            supabase
              .from("stock_movements")
              .select(fields, { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .eq("stock_item_id", itemId)
              .order("recorded_at", { ascending: false })
              .order("id", { ascending: false })
              .limit(1),
          ]);
          if (request !== generation.current) return;
          if (
            stock.error ||
            latest.error ||
            latest.count === null ||
            !Number.isSafeInteger(latest.count) ||
            latest.count < 0 ||
            !latest.data ||
            latest.data.length !== Math.min(1, latest.count)
          ) {
            throw new Error("Comparison unavailable");
          }
          const current = verifyStockRow(stock.data, scope);
          if (current.id !== itemId) throw new Error("Stock identity mismatch");
          const movement = latest.data.length ? verifyMovement(latest.data[0], scope) : null;
          comparison = {
            stock: current,
            latest: movement,
            result: compareRecordedBalance(current, movement),
          };
        } catch {
          comparisonUnavailable = true;
        }
      }
      if (request !== generation.current) return;
      setReview({
        key,
        rows,
        count: result.count,
        sources,
        sourceUnavailable,
        comparison,
        comparisonUnavailable,
        continuity,
        from,
        to,
      });
    } catch {
      if (request === generation.current) {
        setError(
          "Movement evidence unavailable. Check your permissions and inventory migration, then refresh.",
        );
      }
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [organizationId, locationId, itemId, period, filter, page, offset, key, canReviewReceipts]);

  useEffect(() => {
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("online", load);
    return () => {
      generation.current += 1;
      window.removeEventListener("focus", load);
      window.removeEventListener("online", load);
    };
  }, [load, refreshVersion]);

  const names = new Map(items.map((item) => [item.id, item.name]));

  return (
    <section className="surface space-y-4 p-5" aria-label="Stock movement register">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Selected kitchen · recorded evidence</div>
          <h2 className="font-display text-xl">Stock movements & reconciliation</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review signed movements, linked receipts and recorded balances.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={loading}
            onClick={() => void load()}
          >
            Refresh
          </button>
          <button className="btn-secondary min-h-11 px-3 text-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-sm font-medium">
          UK calendar period
          <select
            value={period}
            className="min-h-11 rounded-lg border border-border bg-card px-3"
            onChange={(event) => {
              setPeriod(Number(event.target.value));
              setPage(0);
            }}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Movement type
          <select
            value={filter}
            className="min-h-11 rounded-lg border border-border bg-card px-3"
            onChange={(event) => {
              setFilter(event.target.value as MovementFilter);
              setPage(0);
            }}
          >
            <option value="all">All movements</option>
            {MOVEMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {labels[type]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Stock item
          <select
            value={itemId}
            disabled={!stockReady}
            className="min-h-11 min-w-0 rounded-lg border border-border bg-card px-3"
            onChange={(event) => {
              setItemId(event.target.value);
              setPage(0);
            }}
          >
            <option value="">All items</option>
            {itemId && !names.has(itemId) && (
              <option value={itemId}>Previously selected item</option>
            )}
            {items.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name} · {item.unit} · {item.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!stockReady && (
        <p className="text-xs text-muted-foreground">
          Item list unavailable; the movement register is loaded independently.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Legacy movements may lack recorded units and balances. Different units are never added
        together. Comparing separately read records is not a signed stocktake or proof of physical
        stock. Refresh and investigate any differences before adjusting inventory.
      </p>
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking movement evidence…
        </p>
      ) : !ready || !review ? (
        <p role="alert" className="text-sm text-destructive">
          {error || "Refresh to verify the movement register."}
        </p>
      ) : (
        <>
          {itemId && (
            <div className="rounded-lg border border-border p-4 text-sm">
              {review.comparison ? (
                <>
                  <p className="font-semibold">{comparisons[review.comparison.result]}</p>
                  <p className="mt-1">
                    Recorded stock: {review.comparison.stock.qty} {review.comparison.stock.unit}
                  </p>
                  {review.comparison.latest && (
                    <p className="text-xs text-muted-foreground">
                      Latest visible movement: {ukTime(review.comparison.latest.recorded_at)} ·{" "}
                      {review.comparison.latest.balance_after ?? "No closing balance"}{" "}
                      {review.comparison.latest.unit_snapshot ?? ""}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    Latest comparison includes all visible history, not just the selected period.
                  </p>
                </>
              ) : (
                <p role="alert" className="text-destructive">
                  {review.comparisonUnavailable
                    ? "Balance comparison unavailable. Refresh before relying on it."
                    : "No recorded balance comparison."}
                </p>
              )}
            </div>
          )}
          {itemId && (
            <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
              <p className="font-semibold">Movement-to-movement balance review</p>
              {review.continuity === null ? (
                <p className="text-xs text-muted-foreground">
                  Select all movement types to compare adjacent visible records.
                </p>
              ) : review.continuity.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No adjacent records on this page to compare.
                </p>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {[
                      [
                        "Matching pairs",
                        review.continuity.filter((pair) => pair.result === "match").length,
                      ],
                      [
                        "Differences to investigate",
                        review.continuity.filter((pair) => pair.result === "difference").length,
                      ],
                      [
                        "Not comparable",
                        review.continuity.filter(
                          (pair) => pair.result !== "match" && pair.result !== "difference",
                        ).length,
                      ],
                    ].map(([label, count]) => (
                      <div key={label} className="rounded-lg border border-border p-3">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="font-display text-xl">{count}</p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Compares the older closing balance with the next visible opening balance on this
                    page only. Missing history, legacy records, different units and uncertain time
                    order are not evidence of loss or a completed stocktake.
                  </p>
                </>
              )}
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              ["Matching visible movements", review.count],
              [
                "Receipts on this page",
                review.rows.filter((row) => row.movement_type === "receipt").length,
              ],
              [
                "Legacy records on this page",
                review.rows.filter((row) => row.balance_after === null).length,
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 font-display text-xl">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            UK dates {review.from} to {review.to}, inclusive. Counts reflect visible evidence only.
          </p>
          {review.sourceUnavailable && (
            <p role="alert" className="text-xs text-destructive">
              Receipt sources could not be verified. Movement records remain visible.
            </p>
          )}
          {review.rows.length === 0 ? (
            <p className="py-5 text-sm text-muted-foreground">
              No visible movements match these filters. This does not establish a zero balance.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {review.rows.map((row) => {
                const source = review.sources.get(row.id);
                const legacy = row.balance_after === null;
                const previousPair = review.continuity?.find((pair) => pair.newerId === row.id);
                return (
                  <li key={row.id} className="space-y-2 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {names.get(row.stock_item_id) || "Stock item"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {labels[row.movement_type]} · {ukTime(row.recorded_at)}
                        </p>
                      </div>
                      <p className="font-mono text-sm font-semibold">
                        {row.quantity > 0 ? "+" : ""}
                        {row.quantity} {row.unit_snapshot || "unit not recorded"}
                      </p>
                    </div>
                    {legacy ? (
                      <p className="text-xs text-muted-foreground">
                        Legacy movement — before and after balances were not recorded.
                      </p>
                    ) : (
                      <p className="text-sm">
                        Recorded balance: {row.balance_before} → {row.balance_after}{" "}
                        {row.unit_snapshot}
                      </p>
                    )}
                    {previousPair && previousPair.result !== "match" && (
                      <p className="break-all text-xs text-muted-foreground">
                        {previousPair.result === "difference"
                          ? "Opening balance differs from the next older visible closing balance."
                          : previousPair.result === "legacy"
                            ? "Legacy evidence prevents this comparison."
                            : previousPair.result === "unit-changed"
                              ? "Recorded units differ; no conversion assumed."
                              : "Movement time order is ambiguous; no comparison made."}{" "}
                        Older movement: {previousPair.olderId}
                      </p>
                    )}
                    {source ? (
                      <div className="rounded-lg bg-secondary/40 p-3 text-xs">
                        <p className="font-semibold">Linked accepted receipt · {source.product}</p>
                        <p>
                          {source.supplier} · Note {source.delivery_reference} · Lot{" "}
                          {source.batch_lot}
                        </p>
                        <Link
                          to="/app/goodsin"
                          className="font-semibold underline underline-offset-4"
                        >
                          Review goods-in register
                        </Link>
                      </div>
                    ) : row.movement_type === "receipt" ? (
                      <p className="text-xs text-muted-foreground">
                        Receipt link not confirmed in this view.
                      </p>
                    ) : null}
                    <p className="break-all text-xs text-muted-foreground">
                      Actor: {row.recorded_by === userId ? "Your account" : row.recorded_by}
                      {" · "}Movement: {row.id} · Item: {row.stock_item_id}
                      {row.reference_id ? ` · Source: ${row.reference_id}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <nav
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
            aria-label="Movement pages"
          >
            <span>
              Page {page + 1} of {Math.max(1, Math.ceil(review.count / MOVEMENT_PAGE_SIZE))}
            </span>
            <div className="flex gap-2">
              <button
                className="btn-secondary min-h-11 px-3"
                disabled={page === 0}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </button>
              <button
                className="btn-secondary min-h-11 px-3"
                disabled={offset + MOVEMENT_PAGE_SIZE >= review.count}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  );
}
