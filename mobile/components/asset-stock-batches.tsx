import * as Crypto from "expo-crypto";
import { useState } from "react";
import { orderBatchReview, batchExpiryLabel, type BatchFilter } from "../../shared/batch-review";
import { operationalDate } from "@/lib/operational-day";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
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
      const payload = pending ?? stockBatchPayload(form, workspace, Crypto.randomUUID());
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
    <View style={styles.card}>
      <Text style={styles.title}>Product-linked expiry batches</Text>
      <Text style={styles.detail}>
        Record a real lot against an assigned product. Kitchen balances do not change.
      </Text>
      <Pressable
        accessibilityRole="button"
        style={styles.button}
        disabled={locked || review.loading || pending !== null}
        onPress={() => void review.load()}
      >
        <Text style={styles.title}>Refresh batches</Text>
      </Pressable>
      {review.loading && <Text style={styles.detail}>Checking batch evidence…</Text>}
      {error || review.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error || review.error}
        </Text>
      ) : null}
      {review.data && (
        <>
          <TextInput
            accessibilityLabel="Find product or lot"
            placeholder="Find product or lot"
            style={styles.input}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setLimit(25);
            }}
          />
          {(["assigned", "historical", "all"] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: filter === value }}
              style={[styles.button, filter === value && styles.selected]}
              onPress={() => {
                setFilter(value);
                setLimit(25);
              }}
            >
              <Text style={styles.title}>
                {value === "assigned"
                  ? "Assigned"
                  : value === "historical"
                    ? "Historical"
                    : "All associations"}
              </Text>
            </Pressable>
          ))}
          <Text accessibilityLiveRegion="polite" style={styles.detail}>
            {visible.length} matching records · earliest recorded date first
          </Text>
          {visible.length === 0 && (
            <Text style={styles.detail}>No matching product-linked batches.</Text>
          )}
          {visible.slice(0, limit).map((row) => (
            <View key={row.id} style={styles.record}>
              <Text style={styles.title}>
                {row.product_name} · {row.batch_code}
              </Text>
              <Text style={styles.detail}>
                {row.quantity} {row.unit_snapshot} · Expiry {row.expires_on}
              </Text>
              <Text style={styles.title}>{batchExpiryLabel(row, today, horizon)}</Text>
              <Text style={styles.detail}>
                {row.linked
                  ? "Assigned placement"
                  : "Historical association — no current placement"}{" "}
                · Product {row.stock_item_id.slice(0, 8)}
              </Text>
            </View>
          ))}
          {visible.length > limit && (
            <Pressable
              accessibilityRole="button"
              style={styles.button}
              onPress={() => setLimit((value) => value + 25)}
            >
              <Text style={styles.title}>
                Show more ({Math.min(limit, visible.length)}/{visible.length})
              </Text>
            </Pressable>
          )}
          {review.data.canCreate && workspace.canManage && (
            <>
              <Text style={styles.title}>Assigned product</Text>
              {choices.length === 0 && (
                <Text style={styles.detail}>
                  Link an existing product as an expected stock target first.
                </Text>
              )}
              {choices.map((row) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: form.expected === row.id }}
                  disabled={locked || pending !== null}
                  style={[styles.button, form.expected === row.id && styles.selected]}
                  onPress={() => setForm({ ...form, expected: row.id })}
                >
                  <Text style={styles.title}>
                    {row.name} · {row.unit} · {row.id.slice(0, 8)}
                  </Text>
                </Pressable>
              ))}
              {choices.length > 0 && (
                <>
                  {(
                    [
                      [
                        "quantity",
                        `Actual quantity${selected?.unit ? " (" + selected.unit + ")" : ""}`,
                        14,
                      ],
                      ["batch", "Recorded lot / batch", 160],
                      ["expiry", "Recorded expiry (YYYY-MM-DD)", 10],
                    ] as const
                  ).map(([key, label, max]) => (
                    <View key={key} style={styles.record}>
                      <Text style={styles.title}>{label}</Text>
                      <TextInput
                        accessibilityLabel={label}
                        style={styles.input}
                        value={form[key]}
                        maxLength={max}
                        keyboardType={key === "quantity" ? "decimal-pad" : "default"}
                        editable={!locked && pending === null}
                        onChangeText={(value) => setForm({ ...form, [key]: value })}
                      />
                    </View>
                  ))}
                  <Pressable
                    accessibilityRole="button"
                    disabled={locked || (!pending && !form.expected)}
                    style={styles.button}
                    onPress={() => void submit()}
                  >
                    <Text style={styles.title}>
                      {review.busy
                        ? "Saving…"
                        : pending
                          ? "Retry same batch"
                          : "Record existing-product batch"}
                    </Text>
                  </Pressable>
                </>
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: "#ddd", borderRadius: 12, padding: 12, gap: 10 },
  title: { fontSize: 14, fontWeight: "700", color: "#222" },
  detail: { fontSize: 12, lineHeight: 18, color: "#444" },
  error: { fontSize: 13, color: "#b42318" },
  record: { gap: 4, borderTopWidth: 1, borderColor: "#ddd", paddingTop: 8 },
  button: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#aaa",
    borderRadius: 8,
    padding: 10,
    justifyContent: "center",
  },
  selected: { backgroundColor: "#ffece6", borderColor: "#bd3a24" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#aaa",
    borderRadius: 8,
    padding: 10,
    color: "#222",
  },
});
