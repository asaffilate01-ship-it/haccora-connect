import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";
import type { WasteRow } from "@/lib/waste-evidence";
import {
  verifyWasteStockReview,
  verifyWasteStockMovement,
  wastePostingArgs,
  type WasteReview,
} from "@/lib/waste-stock-posting";

export function WasteStockPosting({ row, onClose }: { row: WasteRow; onClose: () => void }) {
  const [review, setReview] = useState<WasteReview | null>(null);
  const [selected, setSelected] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const lock = useRef(false);
  const candidate =
    review?.status === "review"
      ? review.candidates.find((item) => item.id === selected)
      : undefined;
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setReview(null);
    setSelected("");
    setConfirm(false);
    setError("");
    try {
      const { data, error } = await supabase.rpc("get_waste_stock_review", { p_waste_id: row.id });
      if (error) throw error;
      const verified = verifyWasteStockReview(data, row);
      if (request === generation.current) setReview(verified);
    } catch {
      if (request === generation.current)
        setError(
          "Stock posting unavailable or evidence changed. Refresh or return to the waste register.",
        );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [row]);
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  const post = async () => {
    if (lock.current || loading || error || !confirm || !candidate || candidate.qty < row.qty)
      return;
    lock.current = true;
    setBusy(true);
    const request = generation.current;
    try {
      const { data, error } = await supabase.rpc(
        "post_waste_to_stock",
        wastePostingArgs(row, candidate),
      );
      if (error) throw error;
      const movement = verifyWasteStockMovement(data, row, candidate.id);
      if (request === generation.current) setReview({ status: "posted", movement });
    } catch {
      if (request === generation.current) {
        setConfirm(false);
        setError(
          "Deduction not confirmed. Refresh to check whether it was recorded before retrying.",
        );
      }
    } finally {
      lock.current = false;
      if (request === generation.current) setBusy(false);
    }
  };
  return (
    <section
      className="space-y-3 rounded-xl border border-border bg-card p-4"
      aria-label="Review waste stock deduction"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Waste stock deduction</h3>
        <div className="flex gap-2">
          <button
            className="btn-secondary min-h-11 px-3 text-sm"
            disabled={busy || loading}
            onClick={() => void load()}
          >
            Refresh review
          </button>
          <button className="btn-secondary min-h-11 px-3 text-sm" disabled={busy} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      {loading && <p role="status">Checking stock evidence…</p>}
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {review?.status === "reconcile" && (
        <p className="text-sm">
          Historical or ambiguous evidence requires manual reconciliation. No stock deduction is
          offered.
        </p>
      )}
      {review?.status === "posted" && (
        <p role="status" className="text-sm">
          Deduction recorded: {review.movement.balance_before} → {review.movement.balance_after}{" "}
          {review.movement.unit_snapshot}. Movement {review.movement.id}.
        </p>
      )}
      {!error && review?.status === "review" && (
        <>
          <p className="text-sm">
            Select the exact stock item for {row.qty} {row.unit} of {row.item}. No unit conversion
            is inferred.
          </p>
          {review.candidates.length === 0 ? (
            <p className="text-sm">
              No matching product and unit in this kitchen. Reconcile the stock record first.
            </p>
          ) : (
            <fieldset disabled={busy} className="space-y-3">
              <legend className="sr-only">Stock item</legend>
              {review.candidates.map((item) => (
                <label
                  key={item.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-3 text-sm"
                >
                  <input
                    type="radio"
                    name={`waste-${row.id}`}
                    checked={selected === item.id}
                    disabled={item.qty < row.qty}
                    onChange={() => {
                      setSelected(item.id);
                      setConfirm(false);
                    }}
                  />
                  <span className="min-w-0 break-words">
                    {item.name} · {item.supplier ?? "No supplier"} · {item.qty} {item.unit}{" "}
                    available{item.qty < row.qty ? " · Insufficient stock" : ""} · {item.id}
                  </span>
                </label>
              ))}
              {candidate && (
                <>
                  <p className="text-sm">
                    Balance: {candidate.qty} → {Number((candidate.qty - row.qty).toFixed(2))}{" "}
                    {candidate.unit}
                  </p>
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={confirm}
                      onChange={(e) => setConfirm(e.target.checked)}
                    />
                    I confirm this waste has not already been deducted from stock.
                  </label>
                </>
              )}
              <button
                className="btn-alert-solid min-h-11 px-4 text-sm"
                disabled={!candidate || !confirm || busy}
                onClick={() => void post()}
              >
                {busy ? "Posting…" : "Post stock deduction"}
              </button>
            </fieldset>
          )}
        </>
      )}
    </section>
  );
}
