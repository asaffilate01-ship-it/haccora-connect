import { VendorOrders } from "@/components/vendor-orders";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useState, useCallback } from "react";
import { Pressable, ScrollView, View, Text, StyleSheet } from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen } from "@/lib/theme";
import { mayOrder } from "@/lib/order-builder";
import {
  verifyPurchasePage,
  verifyPurchaseLines,
  PO_PAGE_SIZE,
  type PurchaseOrder,
  type PurchaseLine,
} from "@/lib/purchase-order-evidence";
import { verifyStatement, pounds } from "@/lib/supplier-record";
export default function Orders() {
  const {
    session,
    role,
    workspaceReady,
    loading,
    serviceStatus,
    organizationId,
    locationId,
    actionPermissions,
    locationName,
  } = useSession();
  if (loading) return null;
  if (
    !workspaceReady ||
    !session ||
    !organizationId ||
    !locationId ||
    !role ||
    serviceStatus !== "active" ||
    !mayOrder(role, actionPermissions)
  )
    return <Redirect href="/dashboard" />;
  const approval = role !== "chef" && actionPermissions.includes("purchasing.approvePO");
  return (
    <Register
      key={[session.user.id, organizationId, locationId, role, approval].join(":")}
      org={organizationId}
      site={locationId}
      actor={session.user.id}
      approval={approval}
      label={locationName || "Selected kitchen"}
    />
  );
}
function Register({
  org,
  site,
  actor,
  approval,
  label,
}: {
  org: string;
  site: string;
  actor: string;
  approval: boolean;
  label: string;
}) {
  const [rows, setRows] = useState<PurchaseOrder[]>([]);
  const [page, setPage] = useState(0);
  const [revision, refresh] = useState(0);
  const [total, setTotal] = useState(0);
  const [selected, select] = useState("");
  const [message, setMessage] = useState("Checking orders…");
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setRows([]);
      setTotal(0);
      select("");
      setMessage("Checking orders…");
      async function load() {
        try {
          const access = await supabase.rpc("can_create_itemised_purchase", {
            p_org: org,
            p_site: site,
            p_actor: actor,
          });
          if (access.error || access.data !== true) throw Error();
          const result = await supabase
            .from("purchase_orders")
            .select(
              "id,organization_id,location_id,created_by,po_number,supplier,status,total_eur,line_count,expected_date,created_at,updated_at",
              { count: "exact" },
            )
            .eq("organization_id", org)
            .eq("location_id", site)
            .order("created_at", { ascending: false })
            .order("id")
            .range(page * PO_PAGE_SIZE, (page + 1) * PO_PAGE_SIZE - 1);
          if (!active) return;
          if (result.error) throw Error();
          const orders = verifyPurchasePage(
            result.data,
            result.count,
            { organizationId: org, locationId: site },
            page,
            "all",
          );
          setRows(orders);
          setTotal(result.count ?? 0);
          setMessage(orders.length ? "" : "No orders on this page.");
        } catch {
          if (active)
            setMessage("Orders unavailable. Check your connection and purchasing access.");
        }
      }
      void load();
      return () => {
        active = false;
      };
    }, [org, site, actor, page, revision]),
  );
  return (
    <ScrollView contentContainerStyle={[screen, { gap: 14 }]}>
      <Text style={s.name}>{label} · Purchase orders</Text>
      <Text>Page {page + 1} · Latest first · Online only</Text>
      <Button label="Refresh orders" run={() => refresh((v) => v + 1)} />
      <Button label="Create draft" run={() => router.push("/purchasing")} />
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
      {rows.map((o) => (
        <View key={o.id} style={s.card}>
          <Text style={s.name}>{o.supplier}</Text>
          <Text selectable>{o.po_number}</Text>
          <Text>
            {o.status} · {pounds(Math.round(o.total_eur * 100))} · {o.line_count} lines
          </Text>
          <Text>Expected {o.expected_date || "date not set"}</Text>
          <Button
            label={selected === o.id ? "Close details" : "Review order"}
            run={() => select(selected === o.id ? "" : o.id)}
          />
          {selected === o.id && (
            <>
              <Details order={o} actor={actor} org={org} site={site} approval={approval} />
              {approval && ["sent", "partial", "received"].includes(o.status) && (
                <VendorOrders key={actor + o.id} actor={actor} buyerOrder={o.id} />
              )}
            </>
          )}
        </View>
      ))}
      {page > 0 && <Button label="Previous page" run={() => setPage(page - 1)} />}
      {(page + 1) * PO_PAGE_SIZE < total && (
        <Button label="Next page" run={() => setPage(page + 1)} />
      )}
    </ScrollView>
  );
}
function Details({
  order,
  org,
  site,
  actor,
  approval,
}: {
  order: PurchaseOrder;
  org: string;
  site: string;
  actor: string;
  approval: boolean;
}) {
  const [lines, setLines] = useState<PurchaseLine[]>([]);
  const [note, setNote] = useState("Checking lines…");
  const [statement, setStatement] = useState<ReturnType<typeof verifyStatement> | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function check() {
        try {
          const result = await supabase
            .from("purchase_order_lines")
            .select(
              "id,organization_id,purchase_order_id,description,quantity,unit,unit_price_eur",
              { count: "exact" },
            )
            .eq("organization_id", org)
            .eq("purchase_order_id", order.id)
            .limit(100);
          if (!active) return;
          if (result.error || result.count !== order.line_count) throw Error();
          const items = verifyPurchaseLines(result.data, result.count, order);
          setLines(items);
          setNote(items.length ? "" : "Header only. No lines.");
          if (approval && ["sent", "partial", "received"].includes(order.status)) {
            const { data, error } = await supabase.rpc("supplier_evidence", {
              p_org: org,
              p_site: site,
              p_actor: actor,
              p_order: order.id,
            });
            if (!active) return;
            if (error) throw Error();
            setStatement(verifyStatement(data, org, site, actor, order.id, order.total_eur));
          }
        } catch {
          if (active) setNote("Evidence incomplete. Review this order in More → Purchase review.");
        }
      }
      void check();
      return () => {
        active = false;
      };
    }, [org, site, order, actor, approval]),
  );
  return (
    <View style={{ gap: 8 }}>
      {lines.map((l) => (
        <Text key={l.id}>
          {l.description} · {l.quantity} {l.unit} × {pounds(Math.round(l.unit_price_eur * 100))}
        </Text>
      ))}
      {note ? <Text>{note}</Text> : null}
      {statement && (
        <>
          <Text>
            {statement.variance === null
              ? "Awaiting invoice"
              : "Net less order header " + pounds(statement.variance)}
          </Text>
          {statement.documents.map((d) => (
            <Text key={d.reference + d.kind}>
              {d.kind} · {d.reference} {d.pence ? pounds(d.pence) : ""}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}
function Button({ label, run }: { label: string; run: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={run} style={s.button}>
      <Text style={{ fontWeight: "700", color: "white" }}>{label}</Text>
    </Pressable>
  );
}
const s = StyleSheet.create({
  name: { fontSize: 19, fontWeight: "700", color: colours.ink },
  card: { backgroundColor: colours.brandSoft, padding: 16, gap: 9, borderRadius: 16 },
  button: {
    backgroundColor: colours.ink,
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
