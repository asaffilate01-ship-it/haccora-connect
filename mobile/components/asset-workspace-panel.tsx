import { useState } from "react";
import { AssetStockBatches } from "@/components/asset-stock-batches";
import { ManualAssetStockForm } from "@/components/manual-asset-stock-form";
import { AssetInventoryPanel } from "@/components/asset-inventory-panel";
import { router } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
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

function Button({
  label,
  onPress,
  disabled = false,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, selected && styles.selected, disabled && styles.disabled]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChange,
  numeric = false,
  limit = 160,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  numeric?: boolean;
  limit?: number;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        maxLength={limit}
        keyboardType={numeric ? "decimal-pad" : "default"}
        style={styles.input}
      />
    </View>
  );
}
export function AssetWorkspacePanel({ assetId, scopeKey, category, scanId, onRecorded }: Props) {
  const { data, loading, busy, error, notice, load, mutate } = useAssetWorkspace(assetId, scopeKey);
  const [phase, setPhase] = useState<DayPhase>("opening");
  const [outcome, setOutcome] = useState("");
  const [reading, setReading] = useState("");
  const [notes, setNotes] = useState("");
  const [action, setAction] = useState("");
  const [kind, setKind] = useState<AssetLinkKind>("expected");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [qty, setQty] = useState("");
  const [mode, setMode] = useState<"link" | "contents" | "cleaning">("link");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [expires, setExpires] = useState("");
  const [batch, setBatch] = useState("");
  const [instruction, setInstruction] = useState("");
  const [frequency, setFrequency] = useState("daily");
  const [chemical, setChemical] = useState("");
  const [contact, setContact] = useState("");
  const isCold = coldStorage(category);
  const validReading = reading.trim() ? checkReading(reading) : null;
  const recordCheck = async () => {
    if (
      !scanId ||
      !["pass", "fail"].includes(outcome) ||
      notes.trim().length < 2 ||
      ((isCold || reading.trim()) && validReading === null) ||
      (outcome === "fail" && action.trim().length < 2)
    ) {
      Alert.alert(
        "Check incomplete",
        "Scan the asset and record actual findings and corrective action.",
      );
      return;
    }
    const saved = await mutate(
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
    );
    if (saved) {
      setOutcome("");
      setNotes("");
      setReading("");
      setAction("");
      onRecorded();
    }
  };
  const saveAssignment = async () => {
    let saved = false;
    if (mode === "link") {
      const target = kind === "expected" ? assetQuantity(qty) : null;
      if (
        !data?.choices.some((item) => item.kind === kind && item.id === source) ||
        (kind === "expected" && target === null)
      ) {
        Alert.alert("Choose a register item", "Enter a valid target quantity where required.");
        return;
      }
      saved = await mutate(
        "link_asset_workspace_item",
        { p_kind: kind, p_source: source, p_qty: target },
        "Assignment saved.",
      );
    } else if (mode === "contents") {
      const quantity = assetQuantity(qty);
      if (
        name.trim().length < 2 ||
        quantity === null ||
        quantity <= 0 ||
        !unit.trim() ||
        !expires
      ) {
        Alert.alert(
          "Contents incomplete",
          "Enter product, quantity, unit and recorded expiry date.",
        );
        return;
      }
      saved = await mutate(
        "create_asset_contents",
        {
          p_name: name.trim(),
          p_qty: quantity,
          p_unit: unit.trim(),
          p_expires_on: expires,
          p_batch: batch.trim() || null,
        },
        "Expiry batch recorded and assigned.",
      );
    } else {
      const minutes = contact.trim() ? assetQuantity(contact, 1440) : null;
      if (
        name.trim().length < 2 ||
        instruction.trim().length < 3 ||
        (contact.trim() && (minutes === null || !Number.isInteger(minutes)))
      ) {
        Alert.alert(
          "Method incomplete",
          "Enter the approved instruction and valid contact minutes.",
        );
        return;
      }
      saved = await mutate(
        "create_asset_cleaning_method",
        {
          p_area: name.trim(),
          p_instruction: instruction.trim(),
          p_frequency: frequency,
          p_chemical: chemical.trim() || null,
          p_contact_minutes: minutes,
        },
        "Cleaning method created and assigned.",
      );
    }
    if (saved) {
      setSource("");
      setQty("");
      setName("");
      setUnit("");
      setExpires("");
      setBatch("");
      setInstruction("");
      setChemical("");
      setContact("");
    }
  };

  const choices = (data?.choices ?? []).filter(
    (item) => item.kind === kind && item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <View style={styles.panel}>
      <Text style={styles.heading}>Opening, closing &amp; contents</Text>
      <Button label="Refresh evidence" disabled={busy || loading} onPress={() => void load()} />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.meta}>
          {notice}
        </Text>
      ) : null}
      {loading && <Text style={styles.meta}>Loading asset evidence…</Text>}
      {data && (
        <>
          <Text style={styles.meta}>UK operating date: {data.day}</Text>
          {(["opening", "closing"] as const).map((item) => {
            const check = data.checks.find((row) => row.phase === item);
            return (
              <View key={item} style={styles.record}>
                <Text style={styles.label}>
                  {item === "opening" ? "Start of day" : "End of day"}
                </Text>
                <Text>
                  {check
                    ? check.outcome === "pass"
                      ? "Pass recorded"
                      : "Issue recorded"
                    : "No confirmed check today"}
                </Text>
                {check && (
                  <Text style={styles.meta}>
                    {check.recorded_by_name} ·{" "}
                    {new Date(check.recorded_at).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                    {check.measured_value === null ? "" : " · " + check.measured_value + " °C"}
                  </Text>
                )}
              </View>
            );
          })}
          {data.canRecord && (
            <View style={styles.section}>
              <Text style={styles.label}>Record a daily check</Text>
              <Text style={styles.meta}>
                A scan identifies this equipment. Enter actual findings and follow approved site
                limits.
              </Text>
              {!scanId && (
                <Button label="Scan this asset first" onPress={() => router.push("/scan-asset")} />
              )}
              <View style={styles.actions}>
                <Button
                  label="Start of day"
                  selected={phase === "opening"}
                  onPress={() => setPhase("opening")}
                />
                <Button
                  label="End of day"
                  selected={phase === "closing"}
                  onPress={() => setPhase("closing")}
                />
                <Button
                  label="Pass"
                  selected={outcome === "pass"}
                  onPress={() => setOutcome("pass")}
                />
                <Button
                  label="Issue / fail"
                  selected={outcome === "fail"}
                  onPress={() => setOutcome("fail")}
                />
              </View>
              <Field
                label={isCold ? "Temperature °C (required)" : "Temperature °C (optional)"}
                value={reading}
                onChange={setReading}
                numeric
              />
              <Field label="Observed condition" value={notes} onChange={setNotes} limit={4000} />
              {outcome === "fail" && (
                <Field label="Corrective action" value={action} onChange={setAction} limit={4000} />
              )}
              <Button
                label="Save verified check"
                disabled={busy || !scanId}
                onPress={() => void recordCheck()}
              />
            </View>
          )}
          {kinds.map((item) => (
            <View key={item} style={styles.section}>
              <Text style={styles.label}>{assetLinkLabels[item]}</Text>
              {item === "expected" && (
                <Text style={styles.meta}>Assigned targets, not actual stock counts.</Text>
              )}
              {item === "contents" && (
                <Text style={styles.meta}>
                  Recorded batches, not a physical stock count. Verify dates and contents in person.
                </Text>
              )}
              {data.links.filter((row) => row.kind === item).length === 0 && (
                <Text style={styles.meta}>No linked records.</Text>
              )}
              {data.links
                .filter((row) => row.kind === item)
                .map((row) => (
                  <View key={row.id} style={styles.record}>
                    <Text style={styles.label}>
                      {row.name}
                      {!row.active && " · Inactive source"}
                    </Text>
                    {row.quantity !== null && (
                      <Text>
                        {row.quantity} {row.unit ?? ""}
                      </Text>
                    )}
                    {row.kind === "contents" && (
                      <Text style={styles.meta}>
                        {assetExpiryLabel(row.expires_on, data.day)}
                        {row.batch && " · Batch " + row.batch}
                        {row.quantity === null && " · Quantity not recorded"}
                      </Text>
                    )}
                    {row.instruction && <Text style={styles.meta}>{row.instruction}</Text>}
                    {data.canManage && (
                      <Button
                        label="Unlink"
                        disabled={busy}
                        onPress={() =>
                          Alert.alert("Remove assignment?", "The source record will be retained.", [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Unlink",
                              style: "destructive",
                              onPress: () =>
                                void mutate(
                                  "unlink_asset_workspace_item",
                                  { p_link: row.id },
                                  "Assignment removed.",
                                ),
                            },
                          ])
                        }
                      />
                    )}
                  </View>
                ))}
            </View>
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
            <View style={styles.section}>
              <Text style={styles.label}>Add products or cleaning items</Text>
              <View style={styles.actions}>
                {(["link", "contents", "cleaning"] as const).map((item) => (
                  <Button
                    key={item}
                    label={
                      item === "link"
                        ? "Link existing"
                        : item === "contents"
                          ? "New expiry batch"
                          : "New cleaning method"
                    }
                    selected={mode === item}
                    onPress={() => {
                      setMode(item);
                      setQty("");
                      setName("");
                    }}
                  />
                ))}
              </View>
              {mode === "link" ? (
                <>
                  <View style={styles.actions}>
                    {kinds.map((item) => (
                      <Button
                        key={item}
                        label={assetLinkLabels[item]}
                        selected={kind === item}
                        onPress={() => {
                          setKind(item);
                          setSource("");
                          setSearch("");
                        }}
                      />
                    ))}
                  </View>
                  <Field label="Find a register item" value={search} onChange={setSearch} />
                  <Text style={styles.meta}>
                    Showing {Math.min(choices.length, 30)} of {choices.length} matching items.
                    Search to narrow the list.
                  </Text>
                  {choices.slice(0, 30).map((item) => (
                    <Button
                      key={item.id}
                      label={
                        item.name +
                        (item.unit ? " · " + item.unit : "") +
                        (item.expires_on ? " · " + item.expires_on : "")
                      }
                      selected={source === item.id}
                      onPress={() => setSource(item.id)}
                    />
                  ))}
                  {kind === "expected" && (
                    <Field label="Expected quantity" value={qty} onChange={setQty} numeric />
                  )}
                </>
              ) : (
                <>
                  <Field
                    label={mode === "contents" ? "Product" : "Cleaning item"}
                    value={name}
                    onChange={setName}
                  />
                  {mode === "contents" ? (
                    <>
                      <Field label="Recorded quantity" value={qty} onChange={setQty} numeric />
                      <Field label="Unit" value={unit} onChange={setUnit} limit={20} />
                      <Field
                        label="Recorded expiry (YYYY-MM-DD)"
                        value={expires}
                        onChange={setExpires}
                        limit={10}
                      />
                      <Field label="Batch / lot" value={batch} onChange={setBatch} />
                    </>
                  ) : (
                    <>
                      <Field
                        label="Approved instruction"
                        value={instruction}
                        onChange={setInstruction}
                        limit={2000}
                      />
                      <View style={styles.actions}>
                        {["each_shift", "daily", "weekly", "monthly", "as_needed"].map((item) => (
                          <Button
                            key={item}
                            label={item.replaceAll("_", " ")}
                            selected={frequency === item}
                            onPress={() => setFrequency(item)}
                          />
                        ))}
                      </View>
                      <Field label="Approved chemical" value={chemical} onChange={setChemical} />
                      <Field
                        label="Contact minutes"
                        value={contact}
                        onChange={setContact}
                        numeric
                      />
                    </>
                  )}
                </>
              )}
              <Button
                label="Save assignment"
                disabled={busy}
                onPress={() => void saveAssignment()}
              />
              <View style={styles.actions}>
                <Button label="Stock register" onPress={() => router.push("/stock")} />
                <Button label="Cleaning schedule" onPress={() => router.push("/cleaning")} />
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    borderRadius: 13,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  section: { borderTopWidth: 1, borderTopColor: "#ddd", paddingTop: 12, gap: 8 },
  record: { padding: 10, borderRadius: 9, backgroundColor: "#f5f5f2", gap: 4 },
  heading: { fontSize: 18, fontWeight: "800" },
  label: { fontSize: 14, fontWeight: "700" },
  meta: { fontSize: 12, color: "#555", lineHeight: 18 },
  error: { color: "#b42318", fontSize: 13 },
  field: { gap: 4 },
  input: {
    minHeight: 48,
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
    fontSize: 14,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    minHeight: 48,
    borderColor: "#bbb",
    borderWidth: 1,
    borderRadius: 9,
    padding: 10,
    justifyContent: "center",
  },
  buttonText: { fontWeight: "700", color: "#222", fontSize: 13 },
  selected: { backgroundColor: "#fce8eb", borderColor: "#c8102e" },
  disabled: { opacity: 0.45 },
});
