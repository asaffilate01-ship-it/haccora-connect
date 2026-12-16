import { useState } from "react";
import { AssetStockBatches } from "@/components/AssetStockBatches";
import { ManualAssetStockForm } from "@/components/ManualAssetStockForm";
import { AssetInventoryPanel } from "@/components/AssetInventoryPanel";
import { Link } from "@tanstack/react-router";
import {
  assetExpiryLabel,
  assetLinkLabels,
  assetQuantity,
  checkReading,
  coldStorage,
  type AssetLinkKind,
  type DayPhase,
} from "@/lib/asset-workspace";
import { useAssetWorkspace } from "@/lib/use-asset-workspace";

type Props = {
  assetId: string;
  scopeKey: string;
  category: string | null;
  scanId: string | null;
  onRecorded: () => void;
};
const kinds: AssetLinkKind[] = ["expected", "contents", "cleaning"];

export function AssetWorkspacePanel({ assetId, scopeKey, category, scanId, onRecorded }: Props) {
  const { data, loading, busy, error, notice, load, mutate } = useAssetWorkspace(assetId, scopeKey);
  const [phase, setPhase] = useState<DayPhase>("opening");
  const [outcome, setOutcome] = useState("");
  const [reading, setReading] = useState("");
  const [notes, setNotes] = useState("");
  const [action, setAction] = useState("");
  const [kind, setKind] = useState<AssetLinkKind>("expected");
  const [source, setSource] = useState("");
  const [quantity, setQuantity] = useState("");
  const [mode, setMode] = useState<"link" | "contents" | "cleaning">("link");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [expires, setExpires] = useState("");
  const [batch, setBatch] = useState("");
  const [instruction, setInstruction] = useState("");
  const [frequency, setFrequency] = useState("daily");
  const [chemical, setChemical] = useState("");
  const [contact, setContact] = useState("");
  const [problem, setProblem] = useState("");
  const isCold = coldStorage(category);
  const validReading = reading.trim() ? checkReading(reading) : null;

  const recordCheck = async () => {
    setProblem("");
    if (
      !scanId ||
      !["pass", "fail"].includes(outcome) ||
      notes.trim().length < 2 ||
      ((isCold || reading.trim()) && validReading === null) ||
      (outcome === "fail" && action.trim().length < 2)
    ) {
      setProblem(
        "Scan the asset, enter the actual finding and required reading, and record any corrective action.",
      );
      return;
    }
    if (
      await mutate(
        "record_asset_day_check",
        {
          p_scan: scanId,
          p_phase: phase,
          p_outcome: outcome,
          p_reading: validReading,
          p_notes: notes.trim(),
          p_action: action.trim() || null,
        },
        "Daily check recorded by the server.",
      )
    ) {
      setOutcome("");
      setNotes("");
      setReading("");
      setAction("");
      onRecorded();
    }
  };

  const saveAssignment = async () => {
    setProblem("");
    if (mode === "link") {
      const target = kind === "expected" ? assetQuantity(quantity) : null;
      if (
        !data?.choices.some((item) => item.kind === kind && item.id === source) ||
        (kind === "expected" && target === null)
      ) {
        setProblem("Choose a register item and enter a valid target quantity where required.");
        return;
      }
      if (
        await mutate(
          "link_asset_workspace_item",
          {
            p_kind: kind,
            p_source: source,
            p_qty: target,
          },
          "Assignment saved.",
        )
      ) {
        setSource("");
        setQuantity("");
      }
    } else if (mode === "contents") {
      const qty = assetQuantity(quantity);
      if (name.trim().length < 2 || qty === null || qty <= 0 || !unit.trim() || !expires) {
        setProblem("Enter the product, recorded quantity, unit and actual expiry date.");
        return;
      }
      if (
        await mutate(
          "create_asset_contents",
          {
            p_name: name.trim(),
            p_qty: qty,
            p_unit: unit.trim(),
            p_expires_on: expires,
            p_batch: batch.trim() || null,
          },
          "Expiry batch recorded and assigned.",
        )
      ) {
        setName("");
        setQuantity("");
        setUnit("");
        setExpires("");
        setBatch("");
      }
    } else {
      const minutes = contact.trim() ? assetQuantity(contact, 1440) : null;
      if (
        name.trim().length < 2 ||
        instruction.trim().length < 3 ||
        (contact.trim() && (minutes === null || !Number.isInteger(minutes)))
      ) {
        setProblem(
          "Enter a cleaning item, approved instruction and valid contact time if required.",
        );
        return;
      }
      if (
        await mutate(
          "create_asset_cleaning_method",
          {
            p_area: name.trim(),
            p_instruction: instruction.trim(),
            p_frequency: frequency,
            p_chemical: chemical.trim() || null,
            p_contact_minutes: minutes,
          },
          "Cleaning method created and assigned.",
        )
      ) {
        setName("");
        setInstruction("");
        setChemical("");
        setContact("");
      }
    }
  };

  return (
    <section
      className="surface no-print space-y-4 p-4 sm:p-5"
      aria-label="Asset operating workspace"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Opening, closing &amp; contents</h2>
          <p className="text-sm text-muted-foreground">
            Check this asset, review its assigned products and open its cleaning methods.
          </p>
        </div>
        <button
          className="btn-secondary min-h-11"
          disabled={busy || loading}
          onClick={() => void load()}
        >
          Refresh evidence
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
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm">
          Loading asset evidence…
        </p>
      )}
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["opening", "closing"] as const).map((item) => {
              const check = data.checks.find((row) => row.phase === item);
              return (
                <div key={item} className="rounded-xl border p-3">
                  <h3 className="font-semibold">
                    {item === "opening" ? "Start of day" : "End of day"}
                  </h3>
                  <p className="mt-1 text-sm">
                    {check
                      ? check.outcome === "pass"
                        ? "Pass recorded"
                        : "Issue recorded"
                      : "No confirmed check today"}
                  </p>
                  {check && (
                    <p className="text-xs text-muted-foreground">
                      {check.recorded_by_name} ·{" "}
                      {new Date(check.recorded_at).toLocaleString("en-GB", {
                        timeZone: "Europe/London",
                      })}
                      {check.measured_value === null
                        ? ""
                        : " · " + check.measured_value + " " + (check.measured_unit ?? "")}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            UK operating date: {data.day}. A QR scan identifies equipment; it does not complete a
            check.
          </p>
          {data.canRecord && (
            <div className="space-y-3 rounded-xl border p-4">
              <h3 className="font-semibold">Record a daily check</h3>
              {!scanId && (
                <Link to="/app/assets/scan" className="btn-secondary min-h-11">
                  Scan this asset first
                </Link>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-sm">
                  Check phase
                  <select
                    className="field mt-1"
                    value={phase}
                    onChange={(e) => setPhase(e.target.value as DayPhase)}
                  >
                    <option value="opening">Start of day</option>
                    <option value="closing">End of day</option>
                  </select>
                </label>
                <label className="text-sm">
                  Actual result
                  <select
                    className="field mt-1"
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value)}
                  >
                    <option value="">Select observed result</option>
                    <option value="pass">Pass</option>
                    <option value="fail">Issue / fail</option>
                  </select>
                </label>
                <label className="text-sm">
                  Temperature °C {isCold ? "(required)" : "(optional)"}
                  <input
                    className="field mt-1"
                    inputMode="decimal"
                    value={reading}
                    onChange={(e) => setReading(e.target.value)}
                  />
                </label>
                <label className="text-sm">
                  Observed condition
                  <input
                    className="field mt-1"
                    maxLength={4000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Seal, temperature, cleanliness, contents…"
                  />
                </label>
              </div>
              {outcome === "fail" && (
                <label className="block text-sm">
                  Corrective action
                  <textarea
                    className="field mt-1"
                    maxLength={4000}
                    value={action}
                    onChange={(e) => setAction(e.target.value)}
                  />
                </label>
              )}
              <p className="text-xs text-muted-foreground">
                Use the approved site-specific limits. Do not mark an unchecked asset as passed.
              </p>
              <button
                className="btn-alert-solid min-h-11"
                disabled={busy || !scanId}
                onClick={() => void recordCheck()}
              >
                Save verified check
              </button>
            </div>
          )}
          {kinds.map((item) => (
            <div className="space-y-2 rounded-xl border p-3" key={item}>
              <h3 className="font-semibold">{assetLinkLabels[item]}</h3>
              {item === "expected" && (
                <p className="text-xs text-muted-foreground">
                  Assigned target quantities, not actual stock counts.
                </p>
              )}
              {item === "contents" && (
                <p className="text-xs text-muted-foreground">
                  Recorded batches, not a live physical count. Verify contents and dates in person.
                </p>
              )}
              {data.links.filter((row) => row.kind === item).length === 0 && (
                <p className="text-sm text-muted-foreground">No linked records.</p>
              )}
              {data.links
                .filter((row) => row.kind === item)
                .map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-start justify-between gap-2 border-t pt-2 text-sm"
                  >
                    <div>
                      <p className="font-semibold">
                        {row.name}
                        {!row.active && " · Inactive source"}
                      </p>
                      {row.quantity !== null && (
                        <p>
                          {row.quantity} {row.unit ?? ""}
                        </p>
                      )}
                      {row.kind === "contents" && (
                        <p className="text-xs">
                          {assetExpiryLabel(row.expires_on, data.day)}
                          {row.batch && " · Batch " + row.batch}
                          {row.quantity === null && " · Quantity not recorded"}
                        </p>
                      )}
                      {row.instruction && <p className="text-xs">{row.instruction}</p>}
                    </div>
                    {data.canManage && (
                      <button
                        className="btn-secondary min-h-11"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm("Remove assignment only? The source record is retained.")
                          )
                            void mutate(
                              "unlink_asset_workspace_item",
                              { p_link: row.id },
                              "Assignment removed.",
                            );
                        }}
                      >
                        Unlink
                      </button>
                    )}
                  </div>
                ))}
            </div>
          ))}
          <ManualAssetStockForm
            workspace={data}
            scopeKey={scopeKey}
            busy={busy}
            save={(payload) =>
              mutate("create_asset_manual_stock", payload, "Product assigned to this asset.")
            }
          />
          <AssetStockBatches
            key={`${scopeKey}:${data.assetId}`}
            workspace={data}
            scopeKey={scopeKey}
            busy={busy}
            onSaved={() => void load()}
          />
          <AssetInventoryPanel workspace={data} scopeKey={scopeKey} />
          {data.canManage && (
            <div className="space-y-3 rounded-xl border p-4">
              <h3 className="font-semibold">Add products or cleaning items</h3>
              <div className="flex flex-wrap gap-2">
                {(["link", "contents", "cleaning"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="btn-secondary min-h-11"
                    aria-pressed={mode === item}
                    onClick={() => {
                      setMode(item);
                      setQuantity("");
                      setName("");
                    }}
                  >
                    {item === "link"
                      ? "Link existing"
                      : item === "contents"
                        ? "New expiry batch"
                        : "New cleaning method"}
                  </button>
                ))}
              </div>
              {mode === "link" ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-sm">
                    Assignment type
                    <select
                      className="field mt-1"
                      value={kind}
                      onChange={(e) => {
                        setKind(e.target.value as AssetLinkKind);
                        setSource("");
                      }}
                    >
                      {kinds.map((item) => (
                        <option key={item} value={item}>
                          {assetLinkLabels[item]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    Source register item
                    <select
                      className="field mt-1"
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                    >
                      <option value="">Choose item</option>
                      {data.choices
                        .filter((row) => row.kind === kind)
                        .map((row) => (
                          <option key={row.id} value={row.id}>
                            {row.name}
                            {row.unit && " · " + row.unit}
                            {row.expires_on && " · " + row.expires_on}
                          </option>
                        ))}
                    </select>
                  </label>
                  {kind === "expected" && (
                    <label className="text-sm">
                      Expected quantity
                      <input
                        className="field mt-1"
                        inputMode="decimal"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                    </label>
                  )}
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-sm">
                    {mode === "contents" ? "Product" : "Cleaning item"}
                    <input
                      className="field mt-1"
                      maxLength={160}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  {mode === "contents" ? (
                    <>
                      <label className="text-sm">
                        Recorded quantity
                        <input
                          className="field mt-1"
                          inputMode="decimal"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                        />
                      </label>
                      <label className="text-sm">
                        Unit
                        <input
                          className="field mt-1"
                          maxLength={20}
                          value={unit}
                          onChange={(e) => setUnit(e.target.value)}
                          placeholder="kg, litres, packs"
                        />
                      </label>
                      <label className="text-sm">
                        Recorded expiry date
                        <input
                          className="field mt-1"
                          type="date"
                          value={expires}
                          onChange={(e) => setExpires(e.target.value)}
                        />
                      </label>
                      <label className="text-sm">
                        Batch / lot
                        <input
                          className="field mt-1"
                          maxLength={160}
                          value={batch}
                          onChange={(e) => setBatch(e.target.value)}
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label className="text-sm">
                        Approved instruction
                        <textarea
                          className="field mt-1"
                          maxLength={2000}
                          value={instruction}
                          onChange={(e) => setInstruction(e.target.value)}
                        />
                      </label>
                      <label className="text-sm">
                        Frequency
                        <select
                          className="field mt-1"
                          value={frequency}
                          onChange={(e) => setFrequency(e.target.value)}
                        >
                          {["each_shift", "daily", "weekly", "monthly", "as_needed"].map((item) => (
                            <option key={item} value={item}>
                              {item.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm">
                        Approved chemical
                        <input
                          className="field mt-1"
                          maxLength={160}
                          value={chemical}
                          onChange={(e) => setChemical(e.target.value)}
                        />
                      </label>
                      <label className="text-sm">
                        Contact minutes
                        <input
                          className="field mt-1"
                          inputMode="numeric"
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
              <button
                className="btn-alert-solid min-h-11"
                disabled={busy}
                onClick={() => void saveAssignment()}
              >
                Save assignment
              </button>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link to="/app/stock" className="btn-secondary min-h-11">
                  Stock register
                </Link>
                <Link to="/app/expiry" className="btn-secondary min-h-11">
                  Expiry register
                </Link>
                <Link to="/app/cleaning" className="btn-secondary min-h-11">
                  Cleaning schedule
                </Link>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
