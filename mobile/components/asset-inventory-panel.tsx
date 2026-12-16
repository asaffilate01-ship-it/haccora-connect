import { useState } from "react";
import * as Crypto from "expo-crypto";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { assetExpiryLabel, type AssetWorkspace } from "@/lib/asset-workspace";
import { countableAssetLinks, countObservationLabel } from "@/lib/asset-inventory-observation";
import { useAssetInventoryObservations } from "@/lib/use-asset-inventory-observations";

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
      style={[styles.button, selected && styles.selected, disabled && styles.disabled]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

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
    if (selected && (await save(selected, count, notes, () => Crypto.randomUUID()))) {
      setCount("");
      setNotes("");
    }
  };
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Physical stock observations</Text>
      <Text style={styles.meta}>Count a product target or a batch, not a stock movement.</Text>
      <Button label="Refresh counts" disabled={busy || loading} onPress={() => void load()} />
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
      {loading && <Text style={styles.meta}>Loading count evidence…</Text>}
      {data && (
        <>
          <Text style={styles.label}>Find product or batch</Text>
          <TextInput
            style={styles.input}
            accessibilityLabel="Find product or batch"
            value={search}
            maxLength={100}
            onChangeText={setSearch}
          />
          <Text style={styles.meta}>
            Showing {Math.min(links.length, 30)} of {links.length}
          </Text>
          {links.slice(0, 30).map((row) => (
            <Button
              key={row.id}
              label={
                row.name +
                (row.kind === "expected" ? " — target" : " — batch") +
                (row.batch ? " " + row.batch : "") +
                (row.expires_on ? " · " + row.expires_on : "")
              }
              selected={selectedId === row.id}
              disabled={busy}
              onPress={() => select(row.id)}
            />
          ))}
          {links.length === 0 && <Text style={styles.meta}>No matching active assignments.</Text>}
          {selected && (
            <View style={styles.record}>
              <Text style={styles.label}>{selected.name}</Text>
              <Text style={styles.meta}>
                Recorded reference: {selected.quantity ?? "Unknown"} {selected.unit}
              </Text>
              {selected.kind === "contents" && (
                <Text style={styles.meta}>
                  {assetExpiryLabel(selected.expires_on, workspace.day)}
                </Text>
              )}
              {latest ? (
                <>
                  <Text style={styles.label}>
                    Last observed: {latest.count} {latest.unit}
                  </Text>
                  <Text style={styles.meta}>{countObservationLabel(latest)}</Text>
                  <Text style={styles.meta}>
                    {new Date(latest.recordedAt).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                    {" · Reference at count: "}
                    {latest.reference ?? "Unknown"} {latest.unit}
                  </Text>
                </>
              ) : (
                <Text style={styles.meta}>No confirmed physical count yet.</Text>
              )}
              {data.canRecord && workspace.canRecord && (
                <>
                  <Text style={styles.label}>Actual quantity ({selected.unit})</Text>
                  <TextInput
                    style={styles.input}
                    accessibilityLabel="Actual counted quantity"
                    value={count}
                    keyboardType="decimal-pad"
                    editable={!busy}
                    onChangeText={setCount}
                  />
                  <Text style={styles.label}>Observation / variance note</Text>
                  <TextInput
                    style={styles.input}
                    accessibilityLabel="Observation or variance note"
                    value={notes}
                    maxLength={2000}
                    multiline
                    editable={!busy}
                    onChangeText={setNotes}
                  />
                  <Button
                    label={busy ? "Recording…" : "Record physical count"}
                    disabled={busy || !count.trim()}
                    onPress={() => void record()}
                  />
                </>
              )}
            </View>
          )}
          <Text style={styles.meta}>
            An old count is not proof of today's contents. Do not add product targets and batch
            counts together.
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, borderTopColor: "#ddd", paddingTop: 12, gap: 8 },
  record: { padding: 12, borderRadius: 9, backgroundColor: "#f5f5f2", gap: 8 },
  heading: { fontSize: 16, fontWeight: "800" },
  label: { fontSize: 14, fontWeight: "700", color: "#222" },
  meta: { fontSize: 12, color: "#555", lineHeight: 18 },
  error: { fontSize: 13, color: "#b42318" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#bbb",
    borderRadius: 9,
    padding: 10,
    fontSize: 14,
  },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#bbb",
    borderRadius: 9,
    padding: 10,
    justifyContent: "center",
  },
  selected: { borderColor: "#c8102e", backgroundColor: "#fce8eb" },
  disabled: { opacity: 0.45 },
});
