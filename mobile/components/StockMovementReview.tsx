import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ComplianceCard } from "@/components/compliance-list";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import { supabase } from "@/lib/supabase";
import {
  MOVEMENT_PAGE_SIZE,
  verifyMovementPage,
  reviewVisibleMovementContinuity,
} from "@/lib/stock-movement-review";
import type { StockScope } from "@/lib/stock-evidence";

const fields =
  "id,organization_id,location_id,stock_item_id,movement_type,quantity,balance_before,balance_after,unit_snapshot,recorded_at,recorded_by,reference_table,reference_id";

export function StockMovementReview({
  organizationId,
  locationId,
  itemId,
}: StockScope & { itemId: string }) {
  const [page, setPage] = useState(0);
  const load = useCallback(
    async (current: () => boolean) => {
      const now = new Date();
      const start = operationalDate(now, "Europe/London", -29);
      const window = {
        start: operationalDay(new Date(start + "T12:00:00Z"), "Europe/London").start,
        end: operationalDay(now, "Europe/London").end,
      };
      const offset = page * MOVEMENT_PAGE_SIZE;
      const result = await supabase
        .from("stock_movements")
        .select(fields, { count: "exact" })
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .eq("stock_item_id", itemId)
        .gte("recorded_at", window.start)
        .lt("recorded_at", window.end)
        .order("recorded_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + MOVEMENT_PAGE_SIZE - 1);
      if (!current() || result.error || result.count === null)
        throw new Error("Movement ledger unavailable");
      const scope = { organizationId, locationId, itemId };
      const rows = verifyMovementPage(result.data, result.count, scope, window, "all", page);
      return {
        rows,
        count: result.count,
        continuity: reviewVisibleMovementContinuity(rows, scope),
      };
    },
    [organizationId, locationId, itemId, page],
  );
  const evidence = useFocusedEvidence(load);
  return (
    <View style={{ gap: 8, paddingTop: 8 }}>
      <Text style={{ fontWeight: "700" }}>Movement evidence · 30 UK days</Text>
      {evidence.status === "loading" ? (
        <Text>Loading movement records…</Text>
      ) : evidence.status === "error" ? (
        <ComplianceCard
          title="Ledger unavailable"
          detail="Stock movements cannot be verified. This is not an empty ledger."
        />
      ) : (
        <>
          <Text>
            {evidence.data.count} visible movements. Read-only, not a physical stock count.
          </Text>
          {evidence.data.rows.length === 0 && <Text>No visible movements for this period.</Text>}
          {evidence.data.rows.map((row) => {
            const continuity = evidence.data.continuity.find((c) => c.newerId === row.id);
            return (
              <ComplianceCard
                key={row.id}
                title={
                  row.movement_type +
                  " · " +
                  (row.quantity > 0 ? "+" : "") +
                  row.quantity +
                  " " +
                  (row.unit_snapshot ?? "unit unverified")
                }
                detail={new Date(row.recorded_at).toLocaleString("en-GB", {
                  timeZone: "Europe/London",
                })}
              >
                <Text>
                  {row.balance_before === null
                    ? "Legacy record — balance not verified"
                    : "Recorded balance: " +
                      row.balance_before +
                      " → " +
                      row.balance_after +
                      " " +
                      row.unit_snapshot}
                </Text>
                {continuity && continuity.result !== "match" && (
                  <Text>Adjacent record requires review: {continuity.result}</Text>
                )}
              </ComplianceCard>
            );
          })}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: page === 0 }}
              disabled={page === 0}
              onPress={() => setPage(page - 1)}
              style={{ padding: 12, opacity: page === 0 ? 0.5 : 1 }}
            >
              <Text>Previous</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled: (page + 1) * MOVEMENT_PAGE_SIZE >= evidence.data.count,
              }}
              disabled={(page + 1) * MOVEMENT_PAGE_SIZE >= evidence.data.count}
              onPress={() => setPage(page + 1)}
              style={{
                padding: 12,
                opacity: (page + 1) * MOVEMENT_PAGE_SIZE >= evidence.data.count ? 0.5 : 1,
              }}
            >
              <Text>Next</Text>
            </Pressable>
          </View>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setPage(0);
          evidence.refresh();
        }}
        style={{ padding: 12 }}
      >
        <Text>Refresh movements</Text>
      </Pressable>
    </View>
  );
}
