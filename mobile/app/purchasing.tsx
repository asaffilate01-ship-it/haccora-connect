import { useEffect, useRef, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { stockShortfall, verifyStockRow } from "@/lib/stock-evidence";
import { randomUUID } from "expo-crypto";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen } from "@/lib/theme";
import {
  confirmedOrder,
  emptyEntry,
  mayOrder,
  prepareOrder,
  purchaseArgs,
} from "@/lib/order-builder";

export default function Purchasing() {
  const {
    session,
    organizationId,
    locationId,
    locationName,
    actionPermissions,
    role,
    serviceStatus,
    workspaceReady,
    loading,
  } = useSession();
  if (loading) return null;
  if (
    !workspaceReady ||
    !session ||
    serviceStatus !== "active" ||
    !locationId ||
    !organizationId ||
    !role ||
    !mayOrder(role, actionPermissions)
  )
    return <Redirect href="/dashboard" />;
  return (
    <Draft
      key={[session.user.id, organizationId, locationId, role].join(":")}
      actor={session.user.id}
      org={organizationId}
      site={locationId}
      label={locationName || "Selected premises"}
    />
  );
}

function Draft({
  actor,
  org,
  site,
  label,
}: {
  actor: string;
  org: string;
  site: string;
  label: string;
}) {
  const { role } = useSession();
  const params = useLocalSearchParams<{ stock?: string; scope?: string }>();
  const [vendors, setVendors] = useState<string[]>([]);
  const [vendor, setVendor] = useState("");
  const [rows, setRows] = useState([emptyEntry()]);
  const [message, setMessage] = useState("Checking kitchen access…");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [request, setRequest] = useState("");
  const lock = useRef(false);
  const order = prepareOrder(vendor, rows);
  useEffect(() => {
    let current = true;
    async function check() {
      try {
        const { data, error } = await supabase.rpc("can_create_itemised_purchase", {
          p_org: org,
          p_site: site,
          p_actor: actor,
        });
        if (error || data !== true) throw Error();
        const directory = await supabase
          .from("suppliers")
          .select("name")
          .eq("organization_id", org)
          .eq("location_id", site)
          .eq("status", "approved")
          .order("name")
          .limit(100);
        if (directory.error) throw Error();
        if (!current) return;
        setVendors((directory.data ?? []).map((v: { name: string }) => v.name));
        if (params.stock && params.scope === site) {
          const stock = await supabase
            .from("stock_items")
            .select(
              "id,organization_id,location_id,name,supplier,unit,qty,par,category,created_by,updated_at",
            )
            .eq("id", params.stock)
            .eq("organization_id", org)
            .eq("location_id", site)
            .single();
          if (
            stock.error ||
            !stock.data ||
            stock.data.location_id !== site ||
            stock.data.organization_id !== org
          )
            throw Error();
          const r = verifyStockRow(stock.data, { organizationId: org, locationId: site });
          if (r.id !== params.stock) throw Error();
          const shortfall = stockShortfall(r);
          if (!current) return;
          setVendor(r.supplier || "");
          setRows([
            {
              description: r.name,
              unit: r.unit,
              price: "",
              quantity: shortfall && shortfall > 0 ? String(shortfall) : "",
            },
          ]);
        }
        if (current) {
          setReady(true);
          setMessage(
            "Check physical stock, pack sizes and prices. Saving a draft does not send it.",
          );
        }
      } catch {
        if (current)
          setMessage("Ordering unavailable. Check your connection, permissions and kitchen setup.");
      }
    }
    void check();
    return () => {
      current = false;
    };
  }, [actor, org, site, params.stock, params.scope]);
  async function save() {
    if (!order || lock.current || !ready || saved) return;
    lock.current = true;
    setBusy(true);
    const key = request || randomUUID();
    setRequest(key);
    try {
      const args = purchaseArgs(org, site, actor, key, order);
      const { data, error } = await supabase.rpc("create_itemised_purchase", args);
      if (!request && (error?.code === "P0002" || error?.code === "P0003")) {
        setRequest("");
        setMessage(
          "Draft rejected. Select a single approved supplier at this kitchen and check certificate dates.",
        );
        return;
      }
      if (error || !confirmedOrder(data, args, order.total)) throw Error();
      setSaved(true);
      setMessage(
        "Draft saved · PO-" + key + ". Review in the web purchasing register before dispatch.",
      );
    } catch {
      setMessage(
        "Save unconfirmed. Check the approved supplier name and register for PO-" +
          key +
          " before retrying.",
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  const editable = ready && !request;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[screen, { gap: 14 }]}>
      <Text style={s.small}>{label} · Online only</Text>
      <Text style={s.heading}>Purchase draft</Text>
      <Pressable accessibilityRole="link" style={s.button} onPress={() => router.push("/orders")}>
        <Text>Review purchase orders →</Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={s.small}>
        {message}
      </Text>
      {role !== "chef" && (
        <Pressable
          accessibilityRole="link"
          style={s.button}
          onPress={() => router.push("/suppliers")}
        >
          <Text>View supplier directory →</Text>
        </Pressable>
      )}
      {ready && (
        <>
          <TextInput
            accessibilityLabel="Approved supplier name"
            style={s.input}
            value={vendor}
            placeholder="Exact approved supplier name"
            editable={editable}
            onChangeText={setVendor}
          />
          {editable &&
            [...new Set(vendors)]
              .filter(
                (name) =>
                  name !== vendor && name.toLowerCase().includes(vendor.trim().toLowerCase()),
              )
              .slice(0, 4)
              .map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={"Choose supplier " + name}
                  style={s.button}
                  onPress={() => setVendor(name)}
                >
                  <Text>{name}</Text>
                </Pressable>
              ))}
          {rows.map((row, i) => (
            <View key={i} style={s.card}>
              <Text style={s.label}>Item {i + 1}</Text>
              {(["description", "quantity", "unit", "price"] as const).map((k) => {
                const title = {
                  description: "Product",
                  quantity: "Quantity",
                  unit: "Unit",
                  price: "Price per unit (£)",
                }[k];
                return (
                  <View key={k}>
                    <Text style={s.small}>{title}</Text>
                    <TextInput
                      editable={editable}
                      accessibilityLabel={title + " " + (i + 1)}
                      style={s.input}
                      keyboardType={k === "quantity" || k === "price" ? "decimal-pad" : "default"}
                      value={row[k]}
                      onChangeText={(v) =>
                        setRows((old) => old.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
                      }
                    />
                  </View>
                );
              })}
              {editable && rows.length > 1 && (
                <Pressable
                  accessibilityRole="button"
                  style={s.button}
                  onPress={() => setRows(rows.filter((_, n) => n !== i))}
                >
                  <Text>Remove item {i + 1}</Text>
                </Pressable>
              )}
            </View>
          ))}
          {editable && rows.length < 50 && (
            <Pressable
              accessibilityRole="button"
              style={s.button}
              onPress={() => setRows([...rows, emptyEntry()])}
            >
              <Text>+ Add another product</Text>
            </Pressable>
          )}
          <Text style={s.label}>
            {order
              ? "Total £" + (order.total / 100).toFixed(2)
              : "Enter each product, unit, positive quantity and GBP price."}
          </Text>
          {!saved && (
            <Pressable
              accessibilityRole="button"
              disabled={!order || busy}
              style={[s.button, { backgroundColor: order ? colours.brand : colours.muted }]}
              onPress={save}
            >
              <Text style={{ color: "white", fontWeight: "700" }}>
                {busy ? "Saving…" : request ? "Retry same draft" : "Save draft"}
              </Text>
            </Pressable>
          )}
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  small: { fontSize: 15, color: colours.muted, lineHeight: 22 },
  heading: { fontSize: 28, fontWeight: "900", color: colours.ink },
  label: { fontSize: 18, fontWeight: "700" },
  input: {
    fontSize: 17,
    minHeight: 50,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: "white",
    color: colours.ink,
  },
  card: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colours.canvas,
    gap: 12,
  },
  button: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colours.brandSoft,
    alignItems: "center",
    justifyContent: "center",
  },
});
