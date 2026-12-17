import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { useNetInfo } from "@react-native-community/netinfo";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { colours } from "@/lib/theme";
import {
  matchesCheckSubmission,
  mayCompleteCheck,
  verifyCheckRecord,
  type CheckRecord,
} from "../../shared/check-evidence";

const COLUMNS =
  "id,organization_id,location_id,user_id,title,kind,status,note,created_at,completed_at,idempotency_key";
export function PendingChecks({
  organizationId,
  locationId,
  actor,
  active,
}: {
  organizationId: string;
  locationId: string;
  actor: string;
  active: boolean;
}) {
  const network = useNetInfo();
  const [rows, setRows] = useState<CheckRecord[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const submitting = useRef(false);
  const scope = { organizationId, locationId };
  const online = network.isConnected === true && network.isInternetReachable !== false;
  const load = useCallback(async () => {
    const version = ++generation.current;
    setRows([]);
    setCount(null);
    if (!online || !active) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await supabase
        .from("checks")
        .select(COLUMNS, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("status", "pending")
        .order("created_at")
        .order("id")
        .limit(20);
      if (generation.current !== version) return;
      if (
        result.error ||
        !Array.isArray(result.data) ||
        result.count === null ||
        !Number.isSafeInteger(result.count) ||
        result.count < 0 ||
        result.data.length !== Math.min(result.count, 20)
      )
        throw new Error("Incomplete pending checks");
      const verified = result.data.map((value) =>
        verifyCheckRecord(value, { organizationId, locationId }),
      );
      if (
        new Set(verified.map((value) => value.id)).size !== verified.length ||
        verified.some((value) => value.status !== "pending")
      )
        throw new Error("Invalid pending checks");
      setRows(verified);
      setCount(result.count);
    } catch {
      if (generation.current === version) setCount(null);
    } finally {
      if (generation.current === version) setLoading(false);
    }
  }, [active, online, organizationId, locationId]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );

  const complete = async (row: CheckRecord) => {
    if (
      !online ||
      loading ||
      count === null ||
      submitting.current ||
      !mayCompleteCheck(row, scope, actor, active)
    )
      return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    const version = generation.current;
    try {
      const result = await supabase
        .from("checks")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("id", row.id)
        .eq("user_id", actor)
        .eq("status", "pending")
        .is("completed_at", null)
        .select(COLUMNS)
        .maybeSingle();
      if (
        result.error ||
        !matchesCheckSubmission(result.data, scope, {
          id: row.id,
          user_id: actor,
          status: "completed",
        })
      )
        throw new Error("Not confirmed");
      if (generation.current === version) setMessage("Completion confirmed.");
    } catch {
      if (generation.current === version)
        setMessage("Completion not confirmed. Review the refreshed record before retrying.");
    } finally {
      submitting.current = false;
      if (generation.current === version) await load();
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Pending checks at this premises</Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>
        {!online
          ? "Pending server evidence requires a connection."
          : loading
            ? "Loading…"
            : count === null
              ? "Pending records unavailable."
              : `${count} pending · showing oldest ${rows.length}`}
      </Text>
      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {message}
        </Text>
      ) : null}
      {(online && count !== null ? rows : []).map((row) => (
        <View key={row.id} style={styles.row}>
          <Text style={styles.title}>{row.title}</Text>
          <Text style={styles.body}>
            {row.kind} ·{" "}
            {new Date(row.created_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
          </Text>
          {mayCompleteCheck(row, scope, actor, active) && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              style={styles.button}
              onPress={() => void complete(row)}
            >
              <Text style={styles.action}>Complete my check</Text>
            </Pressable>
          )}
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        disabled={!online || loading || busy}
        style={styles.button}
        onPress={() => void load()}
      >
        <Text style={styles.action}>Refresh pending checks</Text>
      </Pressable>
      <Text style={styles.body}>
        Only the original recorder can complete their pending check. New offline checks are queued
        separately.
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 12,
    backgroundColor: colours.card,
  },
  title: { fontWeight: "800", color: colours.ink, fontSize: 15 },
  body: { fontSize: 13, color: colours.muted },
  row: { gap: 6, borderTopWidth: 1, borderTopColor: colours.line, paddingTop: 10 },
  button: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colours.brandSoft,
  },
  action: { fontWeight: "700", color: colours.ink },
});
