import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import type { StockScope } from "@/lib/stock-evidence";
import {
  STOCK_HISTORY_PAGE_SIZE,
  stockAuditLabel,
  verifyStockHistory,
  type StockAuditEvent,
  type StockSnapshot,
} from "@/lib/stock-audit-evidence";

type Props = StockScope & {
  itemId: string;
  itemName: string;
  userId: string;
  refreshVersion: number;
  onClose: () => void;
};

function balance(snapshot: StockSnapshot) {
  if (snapshot === "outside") return "Outside selected kitchen";
  if (snapshot === null) return "Not recorded";
  return `${snapshot.qty} ${snapshot.unit} · par ${snapshot.par}`;
}

export function StockHistory({
  organizationId,
  locationId,
  itemId,
  itemName,
  userId,
  refreshVersion,
  onClose,
}: Props) {
  const [rows, setRows] = useState<StockAuditEvent[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadedPage, setLoadedPage] = useState(-1);
  const generation = useRef(0);
  const offset = page * STOCK_HISTORY_PAGE_SIZE;
  const ready = !loading && !error && loadedPage === page;

  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setLoadedPage(-1);
    setError("");
    setRows([]);
    try {
      const result = await supabase
        .from("audit_events")
        .select(
          "id,actor_id,action,entity,entity_id,organization_id,location_id,occurred_at,before_data,after_data",
          { count: "exact" },
        )
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("entity", "stock_items")
        .eq("entity_id", itemId)
        .order("occurred_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + STOCK_HISTORY_PAGE_SIZE - 1);
      if (request !== generation.current) return;
      if (result.status === 416 && page > 0) {
        setPage(0);
        return;
      }
      if (result.error || result.count === null) throw new Error("Stock history unavailable");
      if (page > 0 && offset >= result.count) {
        setPage(0);
        return;
      }
      setRows(
        verifyStockHistory(result.data, result.count, page, { organizationId, locationId }, itemId),
      );
      setTotal(result.count);
      setLoadedPage(page);
    } catch {
      if (request === generation.current) {
        setError("Stock history could not be verified. Refresh before relying on these records.");
      }
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [organizationId, locationId, itemId, page, offset]);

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

  return (
    <section className="surface space-y-4 p-5" aria-label="Stock audit history">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Recorded audit evidence</div>
          <h2 className="font-display text-xl">History · {itemName}</h2>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            onClick={() => void load()}
            disabled={loading}
          >
            Refresh
          </button>
          <button className="btn-secondary min-h-11 px-3 text-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Shows audit events visible to your account in this kitchen. A balance change does not
        establish a delivery, waste event or signed stocktake. This view does not verify the
        complete audit hash chain.
      </p>
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking audit history…
        </p>
      ) : !ready ? (
        <p role="alert" className="text-sm text-destructive">
          {error || "Refresh to verify history."}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No visible audit events for this item.</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((event) => (
            <li key={event.id} className="space-y-2 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-sm font-semibold">{stockAuditLabel(event)}</span>
                <time dateTime={event.occurredAt} className="text-xs text-muted-foreground">
                  {new Date(event.occurredAt).toLocaleString("en-GB", {
                    timeZone: "Europe/London",
                  })}
                </time>
              </div>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-xs text-muted-foreground">Before</div>
                  {balance(event.before)}
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">After</div>
                  {balance(event.after)}
                </div>
              </div>
              <p className="break-all text-xs text-muted-foreground">
                Actor:{" "}
                {event.actorId === userId ? "Your account" : (event.actorId ?? "Not recorded")}
                {" · "}Event: {event.id}
              </p>
            </li>
          ))}
        </ul>
      )}
      {ready && (
        <nav
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
          aria-label="Stock history pages"
        >
          <span>
            {total} visible events · Page {page + 1} of{" "}
            {Math.max(1, Math.ceil(total / STOCK_HISTORY_PAGE_SIZE))}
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
              disabled={offset + STOCK_HISTORY_PAGE_SIZE >= total}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
