import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/haccora-client";

import { readEvidencePages } from "@/lib/evidence-pages";

const ORDERS_PER_PAGE = 25;

type ImportedOrder = {
  id: string;
  order_reference: string;
  occurred_at: string;
  received_at: string;
};
type ImportedLine = {
  id: string;
  order_id: string;
  source_line_id: string;
  item_name: string;
  quantity: number;
};
type BatchLink = {
  id: string;
  order_line_id: string;
  batch_id: string;
  evidence_note: string;
  reviewed_at: string;
};
type Lot = {
  id: string;
  batch_code: string;
  product_name: string;
  received_at: string;
  status: "available" | "quarantined";
};
type Props = {
  organizationId: string;
  locationId: string;
  lots: Lot[];
  focusBatchId: string;
};

const db = supabase as any;

export function DishbeeOrderReconciliation(props: Props) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const refreshLot = () => setRevision((current) => current + 1);
  return (
    <>
      {props.focusBatchId && (
        <LotImpact
          key={JSON.stringify([
            props.organizationId,
            props.locationId,
            props.focusBatchId,
            revision,
          ])}
          organizationId={props.organizationId}
          locationId={props.locationId}
          batchId={props.focusBatchId}
          refresh={refreshLot}
        />
      )}
      <OrderPage
        key={JSON.stringify([props.organizationId, props.locationId, page])}
        {...props}
        page={page}
        setPage={setPage}
        refreshLot={refreshLot}
      />
    </>
  );
}

function OrderPage({
  organizationId,
  locationId,
  lots,
  refreshLot,
  page,
  setPage,
}: Props & { page: number; setPage: (page: number) => void; refreshLot: () => void }) {
  const [orders, setOrders] = useState<ImportedOrder[]>([]);
  const [lines, setLines] = useState<ImportedLine[]>([]);
  const [links, setLinks] = useState<BatchLink[]>([]);
  const [selectedLineId, setSelectedLineId] = useState("");
  const [selectedLotId, setSelectedLotId] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [total, setTotal] = useState(0);
  const mounted = useRef(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    if (!mounted.current) return;
    const generation = ++request.current;
    const current = () => mounted.current && request.current === generation;
    setLoading(true);
    setReady(false);
    setSelectedLineId("");
    setSelectedLotId("");
    setReason("");
    try {
      const offset = page * ORDERS_PER_PAGE;
      const o = await db
        .from("dishbee_trace_orders")
        .select("id,order_reference,occurred_at,received_at", { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .order("occurred_at", { ascending: false })
        .order("id")
        .range(offset, offset + ORDERS_PER_PAGE - 1);
      if (!current()) return;
      if (
        o.error ||
        !Array.isArray(o.data) ||
        !Number.isSafeInteger(o.count) ||
        o.count < 0 ||
        o.data.length !== Math.max(0, Math.min(ORDERS_PER_PAGE, o.count - offset))
      )
        throw new Error("Incomplete order page");
      const importedOrders = o.data as ImportedOrder[];
      const orderIds = importedOrders.map((order) => order.id);
      const importedLines = orderIds.length
        ? await readEvidencePages<ImportedLine>(
            (from, to) =>
              db
                .from("dishbee_trace_order_lines")
                .select("id,order_id,source_line_id,item_name,quantity", { count: "exact" })
                .eq("organization_id", organizationId)
                .eq("location_id", locationId)
                .in("order_id", orderIds)
                .order("order_id")
                .order("source_line_id")
                .order("id")
                .range(from, to),
            (line) => line.id,
            current,
          )
        : [];
      const lineIds = importedLines.map((line) => line.id);
      const importedLinks: BatchLink[] = [];
      for (let start = 0; start < lineIds.length; start += 60) {
        const chunk = lineIds.slice(start, start + 60);
        const links = await readEvidencePages<BatchLink>(
          (from, to) =>
            db
              .from("dishbee_trace_batch_links")
              .select("id,order_line_id,batch_id,evidence_note,reviewed_at", { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .in("order_line_id", chunk)
              .order("id")
              .range(from, to),
          (link) => link.id,
          current,
        );
        importedLinks.push(...links);
      }
      if (!current()) return;
      setTotal(o.count);
      setOrders(importedOrders);
      setLines(importedLines);
      setLinks(importedLinks);
      setError("");
      setReady(true);
    } catch {
      if (current())
        setError(
          "Order evidence could not be loaded in full. Refresh to retry before reviewing lot links.",
        );
    } finally {
      if (current()) setLoading(false);
    }
  }, [organizationId, locationId, page]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const orderById = useMemo(() => new Map(orders.map((order) => [order.id, order])), [orders]);
  const visibleLines = useMemo(
    () => lines.filter((line) => orderById.has(line.order_id)),
    [lines, orderById],
  );
  const coveredLineIds = useMemo(() => new Set(links.map((link) => link.order_line_id)), [links]);
  const unresolved = visibleLines.filter((line) => !coveredLineIds.has(line.id));
  const selectedLine = visibleLines.find((line) => line.id === selectedLineId);
  const selectedOrder = selectedLine ? orderById.get(selectedLine.order_id) : null;
  const eligibleLots = selectedOrder
    ? lots.filter((lot) => new Date(lot.received_at) <= new Date(selectedOrder.occurred_at))
    : [];

  const saveLink = async () => {
    if (!ready || loading || busy || !selectedLine || !selectedOrder || !selectedLotId) return;
    if (reason.trim().length < 12 || !eligibleLots.some((lot) => lot.id === selectedLotId)) {
      setError("Choose a lot received before the order and explain its production evidence.");
      return;
    }
    setBusy(true);
    try {
      const { error: writeError } = await db.rpc("link_dishbee_trace_batch", {
        p_line_id: selectedLine.id,
        p_batch_id: selectedLotId,
        p_evidence_note: reason.trim(),
      });
      if (writeError) throw writeError;
      if (!mounted.current) return;
      setNotice("Manager-reviewed lot link recorded; overall order coverage remains unverified.");
      setSelectedLineId("");
      setSelectedLotId("");
      setReason("");
      await load();
    } catch {
      if (mounted.current)
        setError("Lot link could not be confirmed. Refresh and check the record before retrying.");
    } finally {
      if (mounted.current) {
        refreshLot();
        setBusy(false);
      }
    }
  };

  return (
    <section className="surface p-5 space-y-4" aria-labelledby="dishbee-reconciliation-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">CONNECTED ORDER EVIDENCE</div>
          <h2 id="dishbee-reconciliation-title" className="text-xl font-bold mt-1">
            Dishbee order-to-lot reconciliation
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
            Source order references arrive only after the Dishbee producer sends authorised
            handed-over events. Ingredient lot attribution remains a separate manager review.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border p-2"
          disabled={loading || busy}
          onClick={() => void load()}
          aria-label="Refresh imported order evidence"
        >
          <RefreshCw size={18} />
        </button>
      </header>
      <div role="note" className="rounded-lg border border-warning/40 p-3 text-sm">
        <AlertTriangle size={16} className="inline mr-2" />
        No automatic lot assignment, completeness certification, external customer alert or
        cross-platform sale reconciliation. Unknown batch links require further investigation.
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {loading && (
        <p className="text-sm">
          <Loader2 className="inline animate-spin" size={16} /> Loading source orders…
        </p>
      )}

      <nav aria-label="Imported order pages" className="flex flex-wrap items-center gap-3 text-sm">
        {page > 0 && (
          <button
            type="button"
            disabled={busy || loading}
            className="btn-secondary px-3 py-2"
            onClick={() => setPage(page - 1)}
          >
            Newer orders
          </button>
        )}
        {ready && total > 0 && (
          <span>
            {orders.length
              ? `Orders ${page * ORDERS_PER_PAGE + 1}–${page * ORDERS_PER_PAGE + orders.length} of ${total}`
              : "No orders on this page"}
          </span>
        )}
        {ready && (page + 1) * ORDERS_PER_PAGE < total && (
          <button
            type="button"
            disabled={busy}
            className="btn-secondary px-3 py-2"
            onClick={() => setPage(page + 1)}
          >
            Older orders
          </button>
        )}
      </nav>
      {ready && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Statistic label="Imported orders in window" value={orders.length} />
            <Statistic label="Order lines in window" value={visibleLines.length} />
            <Statistic label="Lines without recorded lot links" value={unresolved.length} />
          </div>
          <p className="text-xs text-muted-foreground">
            A recorded link does not establish that every ingredient was accounted for or that all
            orders reached the receiver.
          </p>
          {total === 0 && (
            <p className="rounded-lg border p-3 text-sm">
              No authenticated Dishbee handed-over events have been recorded in this window. Confirm
              the outbound Dishbee webhook is configured before evaluating coverage.
            </p>
          )}
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary/60 text-xs">
                <tr>
                  <th className="p-3">Dishbee order</th>
                  <th className="p-3">Food item</th>
                  <th className="p-3">Qty</th>
                  <th className="p-3">Lot attribution</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleLines.map((line) => {
                  const order = orderById.get(line.order_id);
                  const count = links.filter((link) => link.order_line_id === line.id).length;
                  return (
                    <tr key={line.id}>
                      <td className="p-3 font-mono">{order?.order_reference}</td>
                      <td className="p-3">{line.item_name}</td>
                      <td className="p-3">{line.quantity}</td>
                      <td className="p-3">
                        {count ? (
                          <span className="inline-flex items-center gap-1 text-xs">
                            <CheckCircle2 size={14} /> {count} manager-reviewed link(s); not
                            complete
                          </span>
                        ) : (
                          <span className="text-warning-foreground text-xs">No batch linked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {visibleLines.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-3 text-sm">
                      No source order lines in the loaded window.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border p-4 space-y-3">
            <h3 className="font-semibold">
              Manager review: attribute a source order item to a lot
            </h3>
            <label className="block text-sm">
              Order line
              <select
                className="input mt-1 block w-full"
                disabled={busy}
                value={selectedLineId}
                onChange={(event) => {
                  setReason("");
                  setSelectedLineId(event.target.value);
                  setSelectedLotId("");
                  setError("");
                }}
              >
                <option value="">Select an imported order line</option>
                {visibleLines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {orderById.get(line.order_id)?.order_reference} · {line.item_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Supplier lot (received before this order)
              <select
                className="input mt-1 block w-full"
                disabled={busy}
                value={selectedLotId}
                onChange={(event) => {
                  setReason("");
                  setSelectedLotId(event.target.value);
                }}
              >
                <option value="">Select a traceable ingredient lot</option>
                {eligibleLots.map((lot) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.batch_code} · {lot.product_name} · {lot.status}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Supporting production record / batch usage evidence
              <textarea
                className="input mt-1 w-full min-h-20"
                maxLength={1000}
                disabled={busy}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Explain the dated kitchen production log proving this lot was used"
              />
            </label>
            <button
              type="button"
              className="btn-primary px-4 py-2 text-sm"
              disabled={
                !ready || busy || !selectedLineId || !selectedLotId || reason.trim().length < 12
              }
              onClick={() => void saveLink()}
            >
              {busy ? "Saving…" : "Record manager-reviewed lot link"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

type LotLink = {
  id: string;
  line: { item_name: string; quantity: number; order: { order_reference: string } | null } | null;
};

function LotImpact({
  organizationId,
  locationId,
  batchId,
  refresh,
}: {
  organizationId: string;
  locationId: string;
  batchId: string;
  refresh: () => void;
}) {
  const [links, setLinks] = useState<LotLink[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(25);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const rows = await readEvidencePages<LotLink>(
          (from, to) =>
            db
              .from("dishbee_trace_batch_links")
              .select(
                "id,line:dishbee_trace_order_lines(item_name,quantity,order:dishbee_trace_orders(order_reference))",
                { count: "exact" },
              )
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .eq("batch_id", batchId)
              .order("reviewed_at", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          () => current,
        );
        if (
          rows.some(
            (row) =>
              !row.line?.order?.order_reference ||
              !row.line.item_name ||
              !Number.isSafeInteger(row.line.quantity) ||
              row.line.quantity < 1,
          )
        )
          throw new Error("Incomplete order evidence");
        if (current) setLinks(rows);
      } catch {
        if (current) setFailed(true);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [organizationId, locationId, batchId]);
  return (
    <section className="surface p-5 space-y-3" aria-labelledby="lot-impact-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="lot-impact-title" className="text-lg font-bold">
          Dishbee order lines linked to the selected lot
        </h2>
        <button
          type="button"
          className="btn-secondary px-3 py-2 text-sm"
          disabled={!failed && links === null}
          onClick={refresh}
        >
          Refresh lot evidence
        </button>
      </div>
      {failed ? (
        <p role="alert">
          The linked order history could not be verified. Refresh lot evidence to retry.
        </p>
      ) : links === null ? (
        <p role="status">Loading linked order history…</p>
      ) : links.length === 0 ? (
        <p>
          No imported orders have been manually linked to this lot. Exposure remains unknown, not
          zero.
        </p>
      ) : (
        <>
          <p className="text-sm">
            {links.length} linked order {links.length === 1 ? "line" : "lines"} across the premises’
            imported history.
          </p>
          <ul className="divide-y">
            {links.slice(0, visible).map((link) => (
              <li key={link.id} className="py-2 text-sm">
                <strong>{link.line?.order?.order_reference}</strong> · {link.line?.item_name} ×{" "}
                {link.line?.quantity}
              </li>
            ))}
          </ul>
          {visible < links.length && (
            <button
              type="button"
              className="btn-secondary px-3 py-2 text-sm"
              onClick={() => setVisible((n) => n + 25)}
            >
              Show more linked lines
            </button>
          )}
          <p className="text-xs text-muted-foreground">
            Only manager-reviewed links appear here. Check source records for unlinked sales.
          </p>
        </>
      )}
    </section>
  );
}

function Statistic({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-bold text-2xl tabular-nums mt-1">{value}</div>
    </div>
  );
}
