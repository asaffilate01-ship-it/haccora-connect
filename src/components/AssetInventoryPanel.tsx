import { useState } from "react";
import { assetExpiryLabel, type AssetWorkspace } from "@/lib/asset-workspace";
import {
  countableAssetLinks,
  countObservationLabel,
} from "@/lib/asset-inventory-observation";
import { useAssetInventoryObservations } from "@/lib/use-asset-inventory-observations";

export function AssetInventoryPanel({
  workspace,
  scopeKey,
}: {
  workspace: AssetWorkspace;
  scopeKey: string;
}) {
  const { data, loading, busy, error, notice, load, save } = useAssetInventoryObservations(
    workspace.assetId,
    scopeKey,
  );
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const links = countableAssetLinks(workspace.links, search);
  const selected = countableAssetLinks(workspace.links).find((row) => row.id === selectedId);
  const latest = data?.observations.find((row) => row.assignmentId === selectedId);
  const select = (id: string) => {
    setSelectedId(id);
    setCount("");
    setNotes("");
  };
  const record = async () => {
    if (selected && (await save(selected, count, notes, () => crypto.randomUUID()))) {
      setCount("");
      setNotes("");
    }
  };
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Physical stock observations</h3>
          <p className="text-xs text-muted-foreground">
            Count a product target or a specific batch. These are observations, not stock movements.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary min-h-11"
          disabled={busy || loading}
          onClick={() => void load()}
        >
          Refresh counts
        </button>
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
      {loading && <p role="status">Loading count evidence…</p>}
      {data && (
        <>
          <label className="block text-sm">
            Find product or batch
            <input
              type="search"
              className="field mt-1"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              maxLength={100}
            />
          </label>
          <label className="block text-sm">
            Count target
            <select
              className="field mt-1"
              value={selectedId}
              disabled={busy}
              onChange={(event) => select(event.target.value)}
            >
              <option value="">Choose a product or batch</option>
              {links.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} — {row.kind === "expected" ? "target" : "batch"}{" "}
                  {row.batch ?? ""} {row.expires_on ?? ""}
                </option>
              ))}
            </select>
          </label>
          {links.length === 0 && (
            <p className="text-sm text-muted-foreground">No matching active assignments.</p>
          )}
          {selected && (
            <div className="space-y-3 rounded-lg bg-secondary/30 p-3">
              <p className="text-sm">
                Recorded reference: {selected.quantity ?? "Unknown"} {selected.unit}
              </p>
              {selected.kind === "contents" && (
                <p className="text-xs">{assetExpiryLabel(selected.expires_on, workspace.day)}</p>
              )}
              {latest ? (
                <div className="text-sm">
                  <p className="font-semibold">
                    Last observed: {latest.count} {latest.unit}
                  </p>
                  <p>{countObservationLabel(latest)}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(latest.recordedAt).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                    {" · Reference at count: "}
                    {latest.reference ?? "Unknown"} {latest.unit}
                  </p>
                </div>
              ) : (
                <p className="text-sm">No confirmed physical count yet.</p>
              )}
              {data.canRecord && workspace.canRecord && (
                <>
                  <label className="block text-sm">
                    Actual quantity ({selected.unit})
                    <input
                      className="field mt-1"
                      inputMode="decimal"
                      value={count}
                      disabled={busy}
                      onChange={(event) => setCount(event.target.value)}
                      placeholder="Enter counted quantity"
                    />
                  </label>
                  <label className="block text-sm">
                    Observation / variance note
                    <textarea
                      className="field mt-1"
                      value={notes}
                      disabled={busy}
                      maxLength={2000}
                      onChange={(event) => setNotes(event.target.value)}
                    />
                  </label>
                  <button
                    className="btn-alert-solid min-h-11"
                    disabled={busy || !count.trim()}
                    onClick={() => void record()}
                  >
                    {busy ? "Recording…" : "Record physical count"}
                  </button>
                </>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            An old count is not proof of today's contents. Do not add product targets and batch
            counts together.
          </p>
        </>
      )}
    </div>
  );
}
