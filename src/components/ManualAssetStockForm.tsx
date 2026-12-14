import { useState } from "react";
import { emptyManualAssetStock, manualStockPayload } from "@/lib/manual-asset-stock";
import { useManualStockCapability } from "@/lib/use-manual-stock-capability";
import type { AssetWorkspace } from "@/lib/asset-workspace";

type Props = {
  workspace: AssetWorkspace;
  scopeKey: string;
  busy: boolean;
  save: (payload: Record<string, unknown>) => Promise<boolean>;
};

export function ManualAssetStockForm({ workspace, scopeKey, busy, save }: Props) {
  const capability = useManualStockCapability(workspace.assetId, scopeKey, workspace.canManage);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyManualAssetStock);
  const [error, setError] = useState("");
  const submit = async () => {
    setError("");
    try {
      const payload = manualStockPayload(form, workspace.canRecord, crypto.randomUUID());
      if (await save(payload)) {
        setForm(emptyManualAssetStock);
        setOpen(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Manual stock entry unavailable");
    }
  };
  if (!workspace.canManage) return null;
  if (capability !== "available") {
    return (
      <p className="text-xs text-muted-foreground">
        {capability === "checking"
          ? "Checking manual stock permission…"
          : "New stock item creation is not verified for this asset. Existing assignments remain available."}
      </p>
    );
  }
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <button
        type="button"
        className="btn-secondary min-h-11"
        disabled={busy}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Close new stock form" : "+ Add stock item manually"}
      </button>
      {open && (
        <>
          <p className="text-sm text-muted-foreground">
            Create a new product and assign it to this storage asset. Use Link existing for a
            product already registered. This records an asset assignment, not a stock receipt.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ["name", "Product name", "text", 160],
              ["unit", "Unit (kg, packs, litres)", "text", 20],
              ["category", "Category (optional)", "text", 120],
              ["target", "Expected quantity", "decimal", 20],
              ...(workspace.canRecord
                ? [
                    ["actual", "Actual quantity (optional)", "decimal", 20],
                    ["expiry", "Recorded expiry (optional)", "date", 10],
                    ["batch", "Batch / lot (dated batch only)", "text", 160],
                    ["note", "Observation / missing date note", "text", 2000],
                  ]
                : []),
            ] as const).map(([key, label, type, limit]) => (
              <label key={key} className="block text-sm">
                {label}
                <input
                  className="field mt-1"
                  type={type === "date" ? "date" : "text"}
                  inputMode={type === "decimal" ? "decimal" : undefined}
                  maxLength={limit}
                  disabled={busy}
                  value={form[key as keyof typeof form]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Leave actual quantity blank if unknown. Without a date, an entered count requires a
            note and does not create a dated batch. The kitchen stock balance is not changed.
          </p>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <button
            className="btn-alert-solid min-h-11"
            disabled={busy}
            onClick={() => void submit()}
          >
            Save product to this asset
          </button>
        </>
      )}
    </div>
  );
}
