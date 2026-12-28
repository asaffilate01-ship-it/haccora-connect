import { useCallback, useState } from "react";
import { View, Alert, Text, Pressable, TextInput } from "react-native";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { unpack, labels, choices, actions, type OrderUpdate } from "@/lib/vendor-orders";
import { colours } from "@/lib/theme";
export async function assignedOrders(
  actor: string,
  order?: string,
  event?: OrderUpdate,
  note = "",
  buyer = false,
) {
  const { data, error } = await supabase.rpc("vendor_orders", {
    p_actor: actor,
    p_order: order ?? null,
    p_event: event ?? null,
    p_detail: note.trim(),
    p_buyer: buyer,
  });
  if (error) throw Error("Could not verify access");
  return unpack(data);
}
export function VendorOrders({ actor, buyerOrder }: { actor: string; buyerOrder?: string }) {
  const load = useCallback(
    () => assignedOrders(actor, buyerOrder, undefined, "", !!buyerOrder),
    [actor, buyerOrder],
  );
  const result = useFocusedEvidence(load);
  const [notes, edit] = useState<Record<string, string>>({});
  const [busy, wait] = useState(false);
  async function save(id: string, event: OrderUpdate) {
    if (busy || buyerOrder) return;
    wait(true);
    try {
      await assignedOrders(actor, id, event, notes[id]);
      edit((prev) => ({ ...prev, [id]: "" }));
    } catch {
      Alert.alert("Update not confirmed", "Review the latest status before trying again.");
    } finally {
      wait(false);
      result.refresh();
    }
  }
  return (
    <View style={{ gap: 14 }}>
      {result.status === "error" ? (
        <Text accessibilityRole="alert">
          Supplier updates unavailable. Check your access and retry.
        </Text>
      ) : result.status === "loading" ? (
        <Text>Checking assigned orders…</Text>
      ) : !result.data.length ? (
        <Text>No released orders available.</Text>
      ) : (
        result.data.map((o) => (
          <View
            key={o.id}
            style={{
              backgroundColor: "white",
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colours.line,
              padding: 16,
              gap: 12,
            }}
          >
            {!buyerOrder && (
              <>
                <Text style={{ fontSize: 20, fontWeight: "800" }}>
                  {o.customer} · {o.site}
                </Text>
                <Text>
                  {o.supplier} · {o.number}
                </Text>
                <Text>
                  £{o.total.toFixed(2)} · {o.state} · {o.due ?? "Date to agree"}
                </Text>
                {o.lines.map((l, i) => (
                  <Text key={i}>
                    {l.qty} {l.unit} · {l.name}
                  </Text>
                ))}
              </>
            )}
            {!o.updates.length && <Text>Awaiting supplier response</Text>}
            {o.updates.map((u) => (
              <Text key={u.event}>
                {labels[u.event]} · {new Date(u.at).toLocaleString("en-GB")} {u.detail}
              </Text>
            ))}
            {!buyerOrder && choices(o).length > 0 && (
              <>
                <TextInput
                  accessibilityLabel="Delivery note or issue"
                  placeholder="Delivery note or issue"
                  maxLength={360}
                  value={notes[o.id] ?? ""}
                  onChangeText={(v) => edit({ ...notes, [o.id]: v })}
                  style={{
                    padding: 14,
                    borderColor: colours.line,
                    borderWidth: 1,
                    borderRadius: 12,
                    fontSize: 16,
                  }}
                />
                {choices(o).map((event) => (
                  <Pressable
                    key={event}
                    accessibilityRole="button"
                    disabled={busy || (event === "issue" && !notes[o.id]?.trim())}
                    style={{
                      backgroundColor: colours.ink,
                      padding: 15,
                      borderRadius: 14,
                      opacity: busy || (event === "issue" && !notes[o.id]?.trim()) ? 0.45 : 1,
                    }}
                    onPress={() =>
                      Alert.alert(actions[event], o.number, [
                        { text: "Cancel", style: "cancel" },
                        { text: "Confirm", onPress: () => void save(o.id, event) },
                      ])
                    }
                  >
                    <Text style={{ color: "white", fontWeight: "700" }}>{actions[event]}</Text>
                  </Pressable>
                ))}
              </>
            )}
          </View>
        ))
      )}
      <Pressable
        accessibilityRole="button"
        onPress={result.refresh}
        style={{ minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ fontWeight: "700", color: colours.brand }}>Refresh supplier updates</Text>
      </Pressable>
    </View>
  );
}
