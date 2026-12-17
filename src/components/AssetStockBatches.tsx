import { useState } from "react";
import { orderBatchReview, batchExpiryLabel, type BatchFilter } from "../../shared/batch-review";
import { operationalDate } from "@/lib/operational-day";
import {
  emptyStockBatch,
  stockBatchPayload,
  type StockBatchPayload,
} from "@/lib/asset-stock-batches";
import type { AssetWorkspace } from "@/lib/asset-workspace";
import { useAssetStockBatches } from "@/lib/use-asset-stock-batches";

export function AssetStockBatches({
  workspace,
  scopeKey,
  busy,
  onSaved,
}: {
  workspace: AssetWorkspace;
  scopeKey: string;
  busy: boolean;
  onSaved: () => void;
}) {
  const review = useAssetStockBatches(workspace.assetId, scopeKey);
  const [form, setForm] = useState(emptyStockBatch);
  const [pending, setPending] = useState<StockBatchPayload | null>(null);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(25);
  const [filter, setFilter] = useState<BatchFilter>("assigned");
  const [query, setQuery] = useState("");
  const visible = orderBatchReview(review.data?.rows ?? [], filter, query);
  const today = operationalDate(new Date(), "Europe/London");
  const horizon = operationalDate(new Date(), "Europe/London", 7);
  const choices = workspace.links.filter(
    (row) => row.kind === "expected" && row.active && row.unit,
  );
  const selected = choices.find((row) => row.id === form.expected);
  const locked = busy || review.busy;
  const submit = async () => {
    if (locked || !review.data?.canCreate) return;
    setError("");
    try {
      const payload = pending ?? stockBatchPayload(form, workspace, crypto.randomUUID());
      setPending(payload);
      if (await review.save(payload)) {
        setPending(null);
        setForm(emptyStockBatch);
        onSaved();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid batch evidence");
    }
  };
  return (
    <section className="space-y-3 rounded-xl border p-4" aria-label="Product-linked expiry batches">
      <div className="flex flex-wrap justify-between gap-2">
        <h3 className="font-semibold">Product-linked expiry batches</h3>
        <button
          className="btn-secondary min-h-11"
          disabled={locked || review.loading || pending !== null}
          onClick={() => void review.load()}
        >
          Refresh batches
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        Record a real lot against an assigned stock product. This records expiry and placement only;
        kitchen stock balances do not change.
      </p>
      {review.loading && (
        <p role="status" className="text-sm">
          Checking batch evidence…
        </p>
      )}
      {(error || review.error) && (
        <p role="alert" className="text-sm text-destructive">
          {error || review.error}
        </p>
      )}
      {review.data && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-sm">
              Find product or lot
              <input
                className="field mt-1"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(25);
                }}
              />
            </label>
            <label className="text-sm">
              Placement
              <select
                className="field mt-1"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as BatchFilter);
                  setLimit(25);
                }}
              >
                <option value="assigned">Assigned</option>
                <option value="historical">Historical</option>
                <option value="all">All associations</option>
              </select>
            </label>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {visible.length} matching records · earliest recorded date first
          </p>
          {visible.length === 0 && <p className="text-sm">No matching product-linked batches.</p>}
          {visible.slice(0, limit).map((row) => (
            <div key={row.id} className="border-t pt-2 text-sm">
              <p className="font-semibold">
                {row.product_name} · {row.batch_code}
              </p>
              <p>
                {row.quantity} {row.unit_snapshot} · Expiry {row.expires_on}
              </p>
              <p className="text-xs font-semibold">{batchExpiryLabel(row, today, horizon)}</p>
              <p className="text-xs text-muted-foreground">
                {row.linked
                  ? "Assigned placement"
                  : "Historical association — no current placement"}{" "}
                · Product {row.stock_item_id.slice(0, 8)}
              </p>
            </div>
          ))}
          {visible.length > limit && (
            <button
              className="btn-secondary min-h-11"
              onClick={() => setLimit((value) => value + 25)}
            >
              Show more ({Math.min(limit, visible.length)}/{visible.length})
            </button>
          )}
          {review.data.canCreate &&
            workspace.canManage &&
            (choices.length === 0 ? (
              <p className="text-sm">Link an existing product as an expected stock target first.</p>
            ) : (
              <fieldset disabled={locked || pending !== null} className="grid gap-2 sm:grid-cols-2">
                <label className="text-sm">
                  Assigned product
                  <select
                    className="field mt-1"
                    value={form.expected}
                    onChange={(e) => setForm({ ...form, expected: e.target.value })}
                  >
                    <option value="">Choose product</option>
                    {choices.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name} · {row.unit} · {row.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Actual quantity {selected?.unit && `(${selected.unit})`}
                  <input
                    className="field mt-1"
                    inputMode="decimal"
                    maxLength={14}
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  />
                </label>
                <label className="text-sm">
                  Recorded lot / batch
                  <input
                    className="field mt-1"
                    maxLength={160}
                    value={form.batch}
                    onChange={(e) => setForm({ ...form, batch: e.target.value })}
                  />
                </label>
                <label className="text-sm">
                  Recorded expiry
                  <input
                    className="field mt-1"
                    type="date"
                    value={form.expiry}
                    onChange={(e) => setForm({ ...form, expiry: e.target.value })}
                  />
                </label>
              </fieldset>
            ))}
          {review.data.canCreate && workspace.canManage && choices.length > 0 && (
            <button
              className="btn-alert-solid min-h-11"
              disabled={locked || (!pending && !form.expected)}
              onClick={() => void submit()}
            >
              {review.busy
                ? "Saving…"
                : pending
                  ? "Retry same batch"
                  : "Record existing-product batch"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
