import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import { operationalDate } from "@/lib/operational-day";
import {
  matchingStockCandidates,
  receiptPostingIssue,
  verifyReceiptMovement,
  type ReceiptForStock,
  type ReceiptMovement,
  type StockCandidate,
} from "@/lib/receipt-stock-evidence";

type Props = {
  receipt: ReceiptForStock;
  onClose: () => void;
};

export function ReceiptStockPosting({ receipt, onClose }: Props) {
  const [candidates, setCandidates] = useState<StockCandidate[]>([]);
  const [selected, setSelected] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [movement, setMovement] = useState<ReceiptMovement | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const lock = useRef(false);
  const item = candidates.find((candidate) => candidate.id === selected);
  const issue = receiptPostingIssue(receipt, operationalDate(new Date(), "Europe/London"));

  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError("");
    setCandidates([]);
    setSelected("");
    setConfirmed(false);
    setMovement(null);
    try {
      if (!receipt.organization_id || !receipt.location_id) {
        throw new Error("Receipt scope unavailable");
      }
      // Old databases omit the new marker. Keep receiving operational and
      // never attempt to post until the migration is enabled.
      if (receipt.stock_posting_eligible !== true) return;
      const prior = await supabase
        .from("stock_movements")
        .select("*", { count: "exact" })
        .eq("organization_id", receipt.organization_id)
        .eq("location_id", receipt.location_id)
        .eq("reference_table", "goods_in_logs")
        .eq("reference_id", receipt.id)
        .eq("movement_type", "receipt")
        .limit(2);
      if (request !== generation.current) return;
      if (prior.error || !prior.data || prior.count !== prior.data.length || prior.count > 1) {
        throw new Error("Prior stock posting needs review");
      }
      if (prior.data.length === 1) {
        setMovement(verifyReceiptMovement(prior.data[0], receipt));
        return;
      }
      if (receiptPostingIssue(receipt, operationalDate(new Date(), "Europe/London"))) return;
      const result = await supabase
        .from("stock_items")
        .select("id,organization_id,location_id,name,supplier,unit,qty,updated_at", {
          count: "exact",
        })
        .eq("organization_id", receipt.organization_id)
        .eq("location_id", receipt.location_id)
        .eq("name", receipt.product.trim())
        .order("id")
        .limit(50);
      if (request !== generation.current) return;
      if (result.error || !result.data) throw new Error("Stock unavailable");
      setCandidates(matchingStockCandidates(result.data, result.count, receipt));
    } catch {
      if (request === generation.current) {
        setError("Stock evidence unavailable or inconsistent. Refresh before posting.");
      }
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [receipt]);

  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const post = async () => {
    if (
      lock.current ||
      loading ||
      error ||
      movement ||
      !item ||
      !confirmed ||
      receiptPostingIssue(receipt, operationalDate(new Date(), "Europe/London"))
    ) {
      return;
    }
    lock.current = true;
    setBusy(true);
    const request = generation.current;
    try {
      const result = await supabase.rpc("post_goods_in_to_stock", {
        p_receipt_id: receipt.id,
        p_stock_item_id: item.id,
        p_expected_balance: item.qty,
        p_expected_updated_at: item.updated_at,
        p_confirm_unposted: true,
      });
      if (result.error) throw result.error;
      const saved = verifyReceiptMovement(result.data, receipt, item.id);
      if (request === generation.current) setMovement(saved);
    } catch {
      if (request === generation.current) {
        setConfirmed(false);
        setError(
          "Posting not confirmed. Refresh to check the recorded movement and current balance before retrying. Duplicate, changed or mismatched records require reconciliation.",
        );
      }
    } finally {
      lock.current = false;
      if (request === generation.current) setBusy(false);
    }
  };

  return (
    <section
      className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4"
      aria-label="Review delivery stock posting"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Inventory posting</h3>
        <div className="flex gap-2">
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={loading || busy}
            onClick={() => void load()}
          >
            Refresh
          </button>
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={busy}
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking receipt and stock evidence…
        </p>
      ) : movement ? (
        <div role="status" className="space-y-1 text-sm">
          <p className="font-semibold text-success">Receipt movement confirmed</p>
          <p>
            +{movement.quantity} {movement.unit_snapshot} · {movement.balance_before} →{" "}
            {movement.balance_after} at posting
          </p>
          <p className="break-all text-xs text-muted-foreground">Movement: {movement.id}</p>
          <p className="text-xs text-muted-foreground">
            Historical posting balance, not the current quantity.
          </p>
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : issue ? (
        <p className="text-sm text-muted-foreground">{issue}</p>
      ) : candidates.length === 0 ? (
        <p className="text-sm">
          No matching stock record.{" "}
          <Link to="/app/stock" className="font-semibold underline underline-offset-4">
            Review inventory
          </Link>
          . Match the exact product name, unit and supplier before posting.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            Confirm the physical goods are still suitable and this delivery has not already been
            included in a stock count. This posts the full receipt quantity, not a partial amount.
          </p>
          <label className="grid gap-1 text-sm font-medium">
            Matching stock item
            <select
              value={selected}
              disabled={busy}
              onChange={(event) => {
                setSelected(event.target.value);
                setConfirmed(false);
              }}
              className="min-h-11 rounded-lg border border-border bg-card px-3"
            >
              <option value="">Select the matching item</option>
              {candidates.map((candidate) => (
                <option value={candidate.id} key={candidate.id}>
                  {candidate.name} · {candidate.qty} {candidate.unit} ·{" "}
                  {candidate.supplier || "Supplier not set"} · {candidate.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </label>
          {item && (
            <p className="text-sm">
              Reviewed balance: {item.qty} {item.unit}. Add {receipt.quantity} {receipt.unit}.
            </p>
          )}
          <label className="flex min-h-11 items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={!item || busy}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-1"
            />
            I checked the matching item and confirm these goods are not already included in stock.
          </label>
          <button
            className="btn-alert-solid min-h-11 px-4 text-sm"
            disabled={!item || !confirmed || busy}
            onClick={() => void post()}
          >
            {busy ? "Confirming posting…" : "Post accepted receipt to stock"}
          </button>
        </>
      )}
    </section>
  );
}
