import { Redirect, router } from "expo-router";
import {
  AlertTriangle,
  BookOpenCheck,
  ChevronRight,
  ClipboardCheck,
  ScanLine,
  Sparkles,
  Thermometer,
  Trash2,
  Truck,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { cardShadow, colours, screen, typeScale } from "@/lib/theme";
import { useSession } from "@/lib/session";
import { matchesWorkspaceSearch } from "@/lib/workspace-search";

type Action = [string, string, string, LucideIcon, string?];
const actions: Action[] = [
  ["Temperature", "Fridge, freezer, cooking or cooling reading", "/temperature", Thermometer],
  ["Daily check", "Opening, closing and routine evidence", "/checks", ClipboardCheck],
  ["Delivery", "Accept or reject incoming goods", "/goods-in", Truck, "purchasing.receive"],
  ["Cleaning", "Complete the site cleaning schedule", "/cleaning", Sparkles],
  ["Waste", "Record quantity, reason and known cost", "/waste", Trash2],
  ["Daily diary", "Record problems and corrective action", "/diary", BookOpenCheck],
  ["Incident", "Report a food-safety event", "/incidents", AlertTriangle, "incidents.report"],
  [
    "Scan equipment",
    "Open its details and add a timestamped record",
    "/scan-asset",
    ScanLine,
    "assets.record",
  ],
];

export default function QuickLog() {
  const {
    actionPermissions,
    loading,
    role,
    session,
    workspaceReady,
    serviceStatus,
    organizationId,
    locationId,
    locationName,
    organizationName,
  } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const wide = Math.min(width, 1024) / Math.max(1, fontScale) >= 680;
  const [query, setQuery] = useState("");
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (!organizationId || !locationId || !role) return <Redirect href="/workspaces" />;
  const visibleActions = actions.filter(
    ([, , , , permission]) => !permission || actionPermissions.includes(permission),
  );
  const matching = visibleActions.filter(([title, body, route]) =>
    matchesWorkspaceSearch(query, title, body, route),
  );
  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.eyebrow}>QUICK LOG</Text>
      <Text style={styles.title}>What are you recording?</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/workspaces")}
        style={{ backgroundColor: colours.ink, padding: 14, borderRadius: 14, gap: 5 }}
      >
        <Text style={{ color: "white", fontWeight: "800" }}>
          {[organizationName, locationName].filter(Boolean).join(" · ") || "Current premises"}
        </Text>
        <Text style={{ color: "white" }}>Change premises ›</Text>
      </Pressable>
      <Text style={styles.cardTitle}>Find an authorised task</Text>
      <View style={styles.searchRow}>
        <TextInput
          accessibilityLabel="Find an authorised task"
          value={query}
          onChangeText={setQuery}
          placeholder="e.g. freezer, QR code or delivery"
          placeholderTextColor={colours.muted}
          style={styles.searchInput}
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear task search"
            onPress={() => setQuery("")}
            style={styles.clear}
          >
            <Text style={styles.cardTitle}>Clear</Text>
          </Pressable>
        )}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.body}>
        {matching.length} of {visibleActions.length} available tasks
      </Text>
      {matching.length === 0 && (
        <Text style={styles.intro}>
          {visibleActions.length === 0
            ? "No quick-log tasks are available for your current access."
            : "No matching tasks. Try a different term or clear the search."}
        </Text>
      )}
      <View style={styles.grid}>
        {matching.map(([title, body, route, Icon]) => (
          <Pressable
            accessibilityLabel={`${title}. ${body}`}
            accessibilityRole="button"
            key={route}
            style={({ pressed }) => [
              styles.card,
              { width: wide ? "49%" : "100%" },
              pressed && styles.pressed,
            ]}
            onPress={() => router.push(route)}
          >
            <View style={styles.icon}>
              <Icon color={colours.brand} size={20} strokeWidth={2.4} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{title}</Text>
              <Text style={styles.body}>{body}</Text>
            </View>
            <ChevronRight color={colours.subtle} size={19} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, maxWidth: 1024, gap: 9 },
  eyebrow: {
    color: colours.brand,
    fontSize: typeScale.micro,
    fontWeight: "900",
    letterSpacing: 1.6,
  },
  title: {
    color: colours.ink,
    fontSize: typeScale.title,
    fontWeight: "900",
    letterSpacing: -0.35,
  },
  intro: { color: colours.muted, fontSize: typeScale.body, lineHeight: 16, marginBottom: 4 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 10,
    backgroundColor: colours.card,
    color: colours.ink,
    fontSize: typeScale.body,
  },
  clear: { minHeight: 48, paddingHorizontal: 12, justifyContent: "center" },
  grid: { gap: 10, flexDirection: "row", flexWrap: "wrap" },
  card: {
    ...cardShadow,
    alignItems: "center",
    backgroundColor: colours.card,
    borderColor: colours.line,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 11,
    minHeight: 66,
    padding: 12,
  },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  icon: {
    alignItems: "center",
    backgroundColor: colours.brandSoft,
    borderRadius: 10,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  flex: { flex: 1 },
  cardTitle: { color: colours.ink, fontSize: typeScale.label, fontWeight: "900" },
  body: { color: colours.muted, fontSize: 14, lineHeight: 19, marginTop: 2 },
});
