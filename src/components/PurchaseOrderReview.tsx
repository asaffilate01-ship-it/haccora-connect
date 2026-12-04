import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import {
  PO_REVIEW_LIMIT,
  verifyPurchaseLines,
  verifyPurchaseReceipt,
  verifyReceiptLink,
  type PurchaseLine,
  type PurchaseOrder,
  type PurchaseReceipt,
  type ReceiptLink,
} from "@/lib/purchase-order-evidence";

const receiptFields =
  "id,organization_id,location_id,supplier,product,delivery_reference,batch_lot,quantity,unit,status,received_at";
const linkFields =
  "id,organization_id,location_id,purchase_order_id,receipt_id,linked_by,linked_at";
const money = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });

type LinkedReceipt = { link: ReceiptLink; receipt: PurchaseReceipt | null };
type Props = {
  order: PurchaseOrder;
  canLink: boolean;
  canReviewReceipts: boolean;
  onClose: () => void;
};

export function PurchaseOrderReview({ order, canLink, canReviewReceipts, onClose }: Props) {
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [links, setLinks] = useState<LinkedReceipt[]>([]);
  const [lineError, setLineError] = useState("");
  const [linkError, setLinkError] = useState("");
  const [reference, setReference] = useState("");
  const [candidates, setCandidates] = useState<PurchaseReceipt[]>([]);
  const [selected, setSelected] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [message, setMessage] = useState("");
  const mounted = useRef(false);
  const sequence = useRef(0);
  const lock = useRef(false);
  const allowedStatus = ["sent", "partial", "received"].includes(order.status);

  const load = useCallback(async () => {
    const generation = ++sequence.current;
    setLoading(true);
    setLineError("");
    setLinkError("");
    setLines([]);
    setLinks([]);
    if (!order.organization_id || !order.location_id) {
      setLineError("Order scope unavailable.");
      setLinkError("Order scope unavailable.");
      setLoading(false);
      return;
    }
    try {
      const result = await supabase
        .from("purchase_order_lines")
        .select("id,organization_id,purchase_order_id,description,quantity,unit,unit_price_eur", {
          count: "exact",
        })
        .eq("organization_id", order.organization_id)
        .eq("purchase_order_id", order.id)
        .order("id")
        .limit(PO_REVIEW_LIMIT);
      if (generation !== sequence.current) return;
      if (result.error) throw result.error;
      setLines(verifyPurchaseLines(result.data, result.count, order));
    } catch {
      if (generation === sequence.current) {
        setLineError("Complete order-line evidence is unavailable.");
      }
    }
    try {
      if (generation !== sequence.current) return;
      const result = await supabase
        .from("purchase_order_receipt_links")
        .select(linkFields, { count: "exact" })
        .eq("organization_id", order.organization_id)
        .eq("location_id", order.location_id)
        .eq("purchase_order_id", order.id)
        .order("linked_at", { ascending: false })
        .order("id")
        .limit(PO_REVIEW_LIMIT);
      if (generation !== sequence.current) return;
      if (
        result.error ||
        !result.data ||
        result.count !== result.data.length ||
        result.data.length > PO_REVIEW_LIMIT
      ) {
        throw new Error("Incomplete receipt associations");
      }
      const verified = result.data.map((row) => verifyReceiptLink(row, order));
      const ids = new Set(verified.map((row) => row.receipt_id));
      if (ids.size !== verified.length) throw new Error("Duplicate receipt association");
      const receipts = new Map<string, PurchaseReceipt>();
      if (canReviewReceipts && ids.size) {
        const response = await supabase
          .from("goods_in_logs")
          .select(receiptFields)
          .eq("organization_id", order.organization_id)
          .eq("location_id", order.location_id)
          .in("id", [...ids]);
        if (generation !== sequence.current) return;
        if (!response.error && response.data) {
          for (const raw of response.data) {
            try {
              const receipt = verifyPurchaseReceipt(raw, order);
              if (ids.has(receipt.id)) receipts.set(receipt.id, receipt);
            } catch {
              // Retain the association but do not display unverified source details.
            }
          }
        }
      }
      setLinks(
        verified.map((link) => ({
          link,
          receipt: receipts.get(link.receipt_id) ?? null,
        })),
      );
    } catch {
      if (generation === sequence.current) {
        setLinkError(
          "Receipt associations are unavailable. Check access and the purchasing migration.",
        );
      }
    } finally {
      if (generation === sequence.current) setLoading(false);
    }
  }, [order, canReviewReceipts]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      sequence.current += 1;
    };
  }, [load]);

  const search = async () => {
    const note = reference.trim();
    if (
      lock.current ||
      loading ||
      linkError ||
      !canLink ||
      !allowedStatus ||
      !order.organization_id ||
      !order.location_id ||
      !note ||
      note.length > 160
    ) {
      return;
    }
    lock.current = true;
    setSearching(true);
    setSearched(false);
    setCandidates([]);
    setSelected("");
    setConfirmed(false);
    setMessage("");
    try {
      const result = await supabase
        .from("goods_in_logs")
        .select(receiptFields, { count: "exact" })
        .eq("organization_id", order.organization_id)
        .eq("location_id", order.location_id)
        .eq("supplier", order.supplier)
        .eq("delivery_reference", note)
        .gte("received_at", order.created_at)
        .order("received_at", { ascending: false })
        .order("id")
        .limit(50);
      if (
        result.error ||
        !result.data ||
        result.count !== result.data.length ||
        result.data.length > 50
      ) {
        throw new Error("Search incomplete");
      }
      const seen = new Set<string>();
      const rows = result.data.map((raw) => {
        const receipt = verifyPurchaseReceipt(raw, order);
        if (receipt.delivery_reference !== note || seen.has(receipt.id)) {
          throw new Error("Receipt search mismatch");
        }
        seen.add(receipt.id);
        return receipt;
      });
      if (mounted.current) {
        setCandidates(rows.filter((row) => !links.some(({ link }) => link.receipt_id === row.id)));
        setSearched(true);
      }
    } catch {
      if (mounted.current) setMessage("Receipt search unavailable or incomplete.");
    } finally {
      lock.current = false;
      if (mounted.current) setSearching(false);
    }
  };

  const associate = async () => {
    const receipt = candidates.find((row) => row.id === selected);
    if (
      lock.current ||
      loading ||
      linkError ||
      !canLink ||
      !allowedStatus ||
      !receipt ||
      !confirmed
    ) {
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await supabase.rpc("link_purchase_order_receipt", {
        p_order_id: order.id,
        p_receipt_id: receipt.id,
        p_confirm: true,
      });
      if (result.error) throw result.error;
      const link = verifyReceiptLink(result.data, order, receipt.id);
      if (mounted.current) {
        setSelected("");
        setConfirmed(false);
        setCandidates([]);
        setSearched(false);
        setMessage("Receipt association recorded: " + link.id);
        await load();
      }
    } catch {
      if (mounted.current) {
        setConfirmed(false);
        setMessage(
          "Association not confirmed. Refresh the recorded links before retrying; a receipt may belong to another order.",
        );
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const chosen = candidates.find((row) => row.id === selected);
  const disabled = loading || searching || busy;

  return (
    <section className="surface space-y-4 p-5" aria-label="Purchase order evidence review">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Order evidence · {order.supplier}</div>
          <h2 className="font-display text-xl">{order.po_number}</h2>
        </div>
        <div className="flex gap-2">
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={disabled}
            onClick={() => {
              setCandidates([]);
              setSelected("");
              setConfirmed(false);
              setSearched(false);
              setMessage("");
              void load();
            }}
          >
            Refresh
          </button>
          <button className="btn-secondary min-h-11 px-3 text-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Header amount: {money(order.total_eur)} · Declared lines: {order.line_count}. A recorded
        receipt association does not verify ordered quantities, invoice totals or full fulfilment,
        and it does not post inventory.
      </p>
      <h3 className="text-sm font-semibold">Recorded order lines</h3>
      {loading ? (
        <p className="text-sm text-muted-foreground">Checking evidence…</p>
      ) : lineError ? (
        <p role="alert" className="text-sm text-destructive">
          {lineError}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {lines.length} recorded lines.
            {lines.length !== order.line_count
              ? " Declared line count differs; review required."
              : ""}
          </p>
          {lines.length === 0 ? (
            <p className="text-sm">No recorded itemised lines. Header-only order.</p>
          ) : (
            <ul className="divide-y divide-border">
              {lines.map((line) => (
                <li className="flex flex-wrap justify-between gap-2 py-2 text-sm" key={line.id}>
                  <span>{line.description}</span>
                  <span>
                    {line.quantity} {line.unit} · {money(line.unit_price_eur)} per unit
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <h3 className="text-sm font-semibold">Reviewed receipt associations</h3>
      {!loading && (
        <>
          {linkError ? (
            <p role="alert" className="text-sm text-destructive">
              {linkError}
            </p>
          ) : links.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visible recorded associations.</p>
          ) : (
            <ul className="divide-y divide-border">
              {links.map(({ link, receipt }) => (
                <li key={link.id} className="space-y-1 py-3 text-sm">
                  {receipt ? (
                    <>
                      <p className="font-semibold">
                        {receipt.product} · {receipt.status}
                      </p>
                      <p className="text-muted-foreground">
                        Note {receipt.delivery_reference} · Lot{" "}
                        {receipt.batch_lot || "not recorded"}
                        {receipt.quantity !== null
                          ? ` · ${receipt.quantity} ${receipt.unit || ""}`
                          : ""}
                      </p>
                    </>
                  ) : (
                    <p>Linked receipt source unavailable.</p>
                  )}
                  <p className="break-all text-xs text-muted-foreground">
                    Receipt {link.receipt_id} · Reviewer {link.linked_by}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {canLink && allowedStatus && !linkError && (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <p className="text-sm font-semibold">Find a delivery note for this supplier</p>
              <label className="grid gap-1 text-sm">
                Exact delivery note reference
                <input
                  value={reference}
                  maxLength={160}
                  disabled={disabled}
                  className="min-h-11 rounded-lg border border-border bg-card px-3"
                  onChange={(event) => {
                    setReference(event.target.value);
                    setCandidates([]);
                    setSelected("");
                    setConfirmed(false);
                    setSearched(false);
                    setMessage("");
                  }}
                />
              </label>
              <button
                className="btn-secondary min-h-11 px-3 text-sm"
                disabled={disabled || !reference.trim()}
                onClick={() => void search()}
              >
                {searching ? "Searching…" : "Find receipt"}
              </button>
              {searched && candidates.length === 0 && (
                <p className="text-sm">No unlinked-to-this-order matching receipts found.</p>
              )}
              {candidates.length > 0 && (
                <>
                  <label className="grid gap-1 text-sm">
                    Receipt to associate
                    <select
                      value={selected}
                      disabled={busy}
                      className="min-h-11 rounded-lg border border-border bg-card px-3"
                      onChange={(event) => {
                        setSelected(event.target.value);
                        setConfirmed(false);
                      }}
                    >
                      <option value="">Select reviewed receipt</option>
                      {candidates.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.product} · {row.status} · Lot {row.batch_lot || "not recorded"} ·{" "}
                          {row.id.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {chosen && (
                    <p className="text-sm">
                      {chosen.product} · {chosen.status} ·{" "}
                      {chosen.quantity === null
                        ? "Quantity not recorded"
                        : `${chosen.quantity} ${chosen.unit || ""}`}
                    </p>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={!chosen || busy}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    I have checked this delivery note against this purchase order.
                  </label>
                  <button
                    className="btn-alert-solid min-h-11 px-4 text-sm"
                    disabled={busy || !chosen || !confirmed}
                    onClick={() => void associate()}
                  >
                    {busy ? "Recording…" : "Record association"}
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {message && (
        <p role="status" className="text-sm break-all">
          {message}
        </p>
      )}
    </section>
  );
}
