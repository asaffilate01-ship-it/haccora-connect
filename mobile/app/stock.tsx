import { router } from "expo-router";
import { mayOrder } from "@/lib/order-builder";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { StockMovementReview } from "@/components/StockMovementReview";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import {
  STOCK_FETCH_SIZE,
  STOCK_MAX_ROWS,
  stockBand,
  stockShortfall,
  validStockCount,
  verifyStockPage,
  type StockRow,
  type StockScope,
} from "@/lib/stock-evidence";
import { colours, screen } from "@/lib/theme";

const PAGE_SIZE = 25;
const fields =
  "id,organization_id,location_id,created_by,name,category,supplier,qty,par,unit,updated_at";
type Filter = "all" | "attention" | "empty";

export default function Stock() {
  const { session, workspaceReady, organizationId, locationId, locationName, role, serviceStatus } =
    useSession();
  if (
    !session ||
    !workspaceReady ||
    !organizationId ||
    !locationId ||
    serviceStatus !== "active" ||
    !role ||
    !["owner", "manager", "chef", "staff"].includes(role)
  ) {
    return (
      <View style={styles.page}>
        <Text style={styles.title}>Stock review</Text>
        <Text style={styles.detail}>An active, authorised kitchen workspace is required.</Text>
      </View>
    );
  }
  return (
    <StockView
      key={JSON.stringify([session.user.id, organizationId, locationId, role])}
      organizationId={organizationId}
      locationId={locationId}
      locationName={locationName}
    />
  );
}

function StockView({
  organizationId,
  locationId,
  locationName,
}: StockScope & { locationName: string | null }) {
  const { role, actionPermissions } = useSession();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>("attention");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [movementItem, setMovementItem] = useState<string | null>(null);
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      const rows: StockRow[] = [];
      const seen = new Set<string>();
      let expected = 0;
      for (let offset = 0; offset === 0 || offset < expected; offset += STOCK_FETCH_SIZE) {
        if (!isCurrent()) throw new Error("Stock request superseded");
        const result = await supabase
          .from("stock_items")
          .select(fields, { count: "exact" })
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .order("name")
          .order("id")
          .range(offset, offset + STOCK_FETCH_SIZE - 1);
        if (!isCurrent() || result.error || !validStockCount(result.count)) {
          throw new Error("Stock evidence unavailable");
        }
        if (offset === 0) expected = result.count;
        if (expected > STOCK_MAX_ROWS) throw new Error("Stock review limit exceeded");
        rows.push(
          ...verifyStockPage(
            result.data,
            result.count,
            expected,
            offset,
            { organizationId, locationId },
            seen,
          ),
        );
      }
      if (!isCurrent() || rows.length !== expected) throw new Error("Stock evidence incomplete");
      return { rows, reviewedAt: new Date().toISOString() };
    },
    [organizationId, locationId],
  );
  const evidence = useFocusedEvidence(load);
  const rows = useMemo(() => evidence.data?.rows ?? [], [evidence.data]);
  const summary = useMemo(
    () => ({
      total: rows.length,
      attention: rows.filter((row) => stockBand(row) !== "ok").length,
      empty: rows.filter((row) => stockBand(row) === "empty").length,
    }),
    [rows],
  );
  const matches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter((row) => {
      const band = stockBand(row);
      return (
        (filter === "all" || (filter === "attention" ? band !== "ok" : band === "empty")) &&
        [row.name, row.category, row.supplier].some((v) => (v ?? "").toLowerCase().includes(query))
      );
    });
  }, [rows, search, filter]);
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const visible = matches.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>INVENTORY · SELECTED KITCHEN</Text>
      <Text style={styles.title}>Stock & replenishment</Text>
      <Text style={styles.detail}>
        {locationName ?? "Selected kitchen"} · Read-only recorded balances
      </Text>
      <Text style={styles.detail}>
        Check physical quantities, open purchase orders and delivery evidence before buying. A par
        shortfall is not a purchase order or a demand forecast.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh stock evidence"
        style={styles.button}
        onPress={() => {
          setPage(0);
          evidence.refresh();
        }}
      >
        <Text style={styles.buttonText}>Refresh stock</Text>
      </Pressable>
      {evidence.status === "loading" ? (
        <ActivityIndicator accessibilityLabel="Loading stock records" color={colours.brand} />
      ) : evidence.status === "error" ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          Stock evidence could not be verified. No stock totals are available.
        </Text>
      ) : (
        <>
          <View style={[styles.metrics, width >= 600 && styles.metricsWide]}>
            {[
              ["Recorded items", summary.total],
              ["Need review", summary.attention],
              ["Zero or negative", summary.empty],
            ].map(([label, value]) => (
              <View key={label} style={styles.metric}>
                <Text style={styles.detail}>{label}</Text>
                <Text style={styles.number}>{value}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.detail}>
            Reviewed{" "}
            {new Date(evidence.data.reviewedAt).toLocaleString("en-GB", {
              timeZone: "Europe/London",
            })}{" "}
            (UK time)
          </Text>
          <TextInput
            accessibilityLabel="Search stock"
            placeholder="Item, category or supplier"
            placeholderTextColor={colours.muted}
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setPage(0);
            }}
            style={styles.input}
          />
          <View style={styles.filters}>
            {(["all", "attention", "empty"] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: filter === value }}
                style={[styles.button, filter === value && styles.selected]}
                onPress={() => {
                  setFilter(value);
                  setPage(0);
                }}
              >
                <Text style={styles.buttonText}>
                  {value === "all"
                    ? "All items"
                    : value === "attention"
                      ? "Needs review"
                      : "No stock"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.detail}>
            {matches.length} matching items · Page {currentPage + 1} of {pages}
          </Text>
          {visible.length === 0 ? (
            <Text style={styles.detail}>No matching visible records. Check physical stock.</Text>
          ) : (
            visible.map((row) => {
              const band = stockBand(row);
              const shortfall = stockShortfall(row);
              return (
                <View key={row.id} style={styles.card}>
                  <Text style={styles.itemTitle}>{row.name}</Text>
                  <Text style={styles.detail}>
                    {row.category || "Uncategorised"} · {row.supplier || "Supplier not recorded"}
                  </Text>
                  <View style={[styles.metrics, width >= 600 && styles.metricsWide]}>
                    <View style={styles.metric}>
                      <Text style={styles.detail}>Recorded on hand</Text>
                      <Text style={styles.quantity}>
                        {row.qty} {row.unit}
                      </Text>
                    </View>
                    <View style={styles.metric}>
                      <Text style={styles.detail}>Par target</Text>
                      <Text style={styles.quantity}>
                        {row.par > 0 ? `${row.par} ${row.unit}` : "Not set"}
                      </Text>
                    </View>
                  </View>
                  <Text style={band === "empty" ? styles.error : styles.detail}>
                    {band === "empty"
                      ? "Zero or negative stock"
                      : band === "below"
                        ? "Below par"
                        : "No recorded shortage against target"}
                    {shortfall !== null && shortfall > 0
                      ? ` · Short by ${shortfall} ${row.unit}`
                      : ""}
                  </Text>
                  {shortfall !== null && shortfall > 0 && mayOrder(role, actionPermissions) && (
                    <Pressable
                      accessibilityRole="button"
                      style={{ paddingVertical: 16 }}
                      onPress={() =>
                        router.push({
                          pathname: "/purchasing",
                          params: { stock: row.id, scope: locationId },
                        })
                      }
                    >
                      <Text style={{ fontWeight: "700", color: colours.brand }}>
                        Prepare replenishment →
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: movementItem === row.id }}
                    onPress={() => setMovementItem(movementItem === row.id ? null : row.id)}
                    style={styles.button}
                  >
                    <Text style={styles.buttonText}>
                      {movementItem === row.id ? "Close movement review" : "Review movements"}
                    </Text>
                  </Pressable>
                  {movementItem === row.id && (
                    <StockMovementReview
                      key={row.id}
                      organizationId={organizationId}
                      locationId={locationId}
                      itemId={row.id}
                    />
                  )}
                  {row.par === 0 && (
                    <Text style={styles.detail}>Ask your manager to review the par target.</Text>
                  )}
                </View>
              );
            })
          )}
          <View style={styles.filters}>
            <Pressable
              accessibilityRole="button"
              disabled={currentPage === 0}
              style={[styles.button, currentPage === 0 && styles.disabled]}
              onPress={() => setPage(currentPage - 1)}
            >
              <Text style={styles.buttonText}>Previous</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={currentPage + 1 >= pages}
              style={[styles.button, currentPage + 1 >= pages && styles.disabled]}
              onPress={() => setPage(currentPage + 1)}
            >
              <Text style={styles.buttonText}>Next</Text>
            </Pressable>
          </View>
        </>
      )}
      <Text style={styles.detail}>
        This screen requires an online read. Use More → Stock adjustments for reviewed adjustments
        and receipt posting.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...screen, maxWidth: 960, gap: 12 },
  eyebrow: {
    color: colours.brand,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  title: { color: colours.ink, fontSize: 23, fontWeight: "900" },
  detail: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  error: {
    color: colours.danger,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
  },
  card: {
    gap: 8,
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 14,
    backgroundColor: colours.card,
    padding: 14,
  },
  metrics: { flexDirection: "column", gap: 8 },
  metricsWide: { flexDirection: "row", flexWrap: "wrap" },
  metric: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 120,
    padding: 10,
    backgroundColor: colours.canvas,
    borderRadius: 10,
  },
  number: { fontSize: 23, fontWeight: "900", color: colours.ink },
  quantity: { fontSize: 15, fontWeight: "800", color: colours.ink },
  itemTitle: { fontSize: 16, fontWeight: "800", color: colours.ink },
  input: {
    minHeight: 48,
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: colours.card,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colours.ink,
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: colours.card,
    paddingHorizontal: 14,
  },
  buttonText: { color: colours.ink, fontSize: 13, fontWeight: "700" },
  selected: { backgroundColor: colours.brandSoft, borderColor: colours.brand },
  disabled: { opacity: 0.45 },
});
