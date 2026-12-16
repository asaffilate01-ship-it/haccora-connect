import { useState } from "react";
import * as Crypto from "expo-crypto";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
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
      const payload = manualStockPayload(form, workspace.canRecord, Crypto.randomUUID());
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
      <Text style={styles.meta}>
        {capability === "checking"
          ? "Checking manual stock permission…"
          : "New stock item creation is not verified for this asset."}
      </Text>
    );
  }
  const fields: Array<[keyof typeof form, string, boolean, number]> = [
    ["name", "Product name", false, 160],
    ["unit", "Unit (kg, packs, litres)", false, 20],
    ["category", "Category (optional)", false, 120],
    ["target", "Expected quantity", true, 20],
  ];
  if (workspace.canRecord) {
    fields.push(
      ["actual", "Actual quantity (optional)", true, 20],
      ["expiry", "Recorded expiry YYYY-MM-DD (optional)", false, 10],
      ["batch", "Batch / lot (dated batch only)", false, 160],
      ["note", "Observation / missing date note", false, 2000],
    );
  }
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: busy }}
        disabled={busy}
        style={styles.button}
        onPress={() => setOpen((value) => !value)}
      >
        <Text style={styles.title}>
          {open ? "Close new stock form" : "+ Add stock item manually"}
        </Text>
      </Pressable>
      {open && (
        <>
          <Text style={styles.meta}>
            Create a new product for this asset. Link existing products instead. No stock receipt or
            kitchen balance adjustment is made.
          </Text>
          {fields.map(([key, label, numeric, maxLength]) => (
            <View key={key} style={styles.field}>
              <Text style={styles.title}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                style={styles.input}
                value={form[key]}
                editable={!busy}
                keyboardType={numeric ? "decimal-pad" : "default"}
                maxLength={maxLength}
                onChangeText={(value) => setForm({ ...form, [key]: value })}
              />
            </View>
          ))}
          <Text style={styles.meta}>
            Leave unknown actual quantity blank. An undated count needs a note; no date is inferred.
          </Text>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={styles.button}
            onPress={() => void submit()}
          >
            <Text style={styles.title}>Save product to this asset</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: "#ddd", borderRadius: 12, padding: 12, gap: 10 },
  field: { gap: 4 },
  title: { fontSize: 14, fontWeight: "700", color: "#222" },
  meta: { fontSize: 12, lineHeight: 18, color: "#555" },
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
});
