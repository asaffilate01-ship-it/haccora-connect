import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { supabase } from "@/lib/supabase";
import { colours } from "@/lib/theme";
import type { WasteRow } from "@/lib/waste-evidence";
import {
  verifyWasteStockReview,
  verifyWasteStockMovement,
  wastePostingArgs,
  type WasteReview,
} from "@/lib/waste-stock-posting";

export function WasteStockPosting({
  row,
  userId,
  onClose,
}: {
  row: WasteRow;
  userId: string;
  onClose: () => void;
}) {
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
      const auth = await supabase.auth.getUser();
      const context = await supabase.rpc("get_my_context");
      const workspace = context.data as Record<string, unknown> | null;
      if (
        request !== generation.current ||
        auth.error ||
        auth.data.user?.id !== userId ||
        context.error ||
        !workspace ||
        workspace.organization_id !== row.organization_id ||
        workspace.location_id !== row.location_id ||
        workspace.membership_status !== "active" ||
        workspace.service_status !== "active" ||
        !["owner", "manager", "chef"].includes(String(workspace.role))
      )
        throw new Error("Workspace unavailable");
      const session = await supabase.auth.getSession();
      if (
        request !== generation.current ||
        session.error ||
        session.data.session?.user.id !== userId
      )
        throw new Error("Account changed");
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
    <View style={styles.panel}>
      <Text style={styles.heading}>Waste stock deduction</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={busy || loading}
          onPress={() => void load()}
          style={styles.button}
        >
          <Text style={styles.text}>Refresh review</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onClose}
          style={styles.button}
        >
          <Text style={styles.text}>Close</Text>
        </Pressable>
      </View>
      {loading && (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          Checking stock evidence…
        </Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.text}>
          {error}
        </Text>
      )}
      {review?.status === "reconcile" && (
        <Text style={styles.text}>
          Historical or ambiguous evidence requires manual reconciliation. No stock deduction is
          offered.
        </Text>
      )}
      {review?.status === "posted" && (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          Deduction recorded: {review.movement.balance_before} → {review.movement.balance_after}{" "}
          {review.movement.unit_snapshot}. Movement {review.movement.id}.
        </Text>
      )}
      {!error && review?.status === "review" && (
        <>
          <Text style={styles.text}>
            Select the exact stock item for {row.qty} {row.unit} of {row.item}. No unit conversion
            is inferred.
          </Text>
          {review.candidates.length === 0 && (
            <Text style={styles.text}>
              No matching product and unit in this kitchen. Reconcile the stock record first.
            </Text>
          )}
          {review.candidates.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityState={{
                checked: selected === item.id,
                disabled: busy || item.qty < row.qty,
              }}
              disabled={busy || item.qty < row.qty}
              onPress={() => {
                setSelected(item.id);
                setConfirm(false);
              }}
              style={[styles.button, selected === item.id && styles.selected]}
            >
              <Text style={styles.text}>
                {item.name} · {item.supplier ?? "No supplier"} · {item.qty} {item.unit} available
                {item.qty < row.qty ? " · Insufficient stock" : ""} · {item.id}
              </Text>
            </Pressable>
          ))}
          {candidate && (
            <>
              <Text style={styles.text}>
                Balance: {candidate.qty} → {Number((candidate.qty - row.qty).toFixed(2))}{" "}
                {candidate.unit}
              </Text>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: confirm, disabled: busy }}
                disabled={busy}
                onPress={() => setConfirm(!confirm)}
                style={[styles.button, confirm && styles.selected]}
              >
                <Text style={styles.text}>
                  {confirm ? "✓ " : "□ "}I confirm this waste has not already been deducted from
                  stock.
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!confirm || busy}
                onPress={() => void post()}
                style={[styles.button, (!confirm || busy) && styles.disabled]}
              >
                <Text style={styles.heading}>{busy ? "Posting…" : "Post stock deduction"}</Text>
              </Pressable>
            </>
          )}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  panel: { gap: 10, borderWidth: 1, borderRadius: 12, borderColor: colours.line, padding: 12 },
  heading: { color: colours.ink, fontSize: 15, fontWeight: "700" },
  text: { color: colours.ink, fontSize: 13, lineHeight: 19 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    minHeight: 44,
    justifyContent: "center",
    borderColor: colours.line,
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
  },
  selected: { borderColor: colours.brand, borderWidth: 2 },
  disabled: { opacity: 0.5 },
});
