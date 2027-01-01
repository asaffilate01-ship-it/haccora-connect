import { usePanel } from "@/lib/use-panel";
import { inspectorDestination } from "@/lib/inspector-access";
import { mayOrder } from "@/lib/order-builder";
import { Redirect, router } from "expo-router";
import { useRef, useState } from "react";
import {
  BellRing,
  Boxes,
  Building2,
  BookOpenCheck,
  CreditCard,
  ChevronRight,
  ClipboardCheck,
  FileArchive,
  FileCheck2,
  GraduationCap,
  HeartPulse,
  Lightbulb,
  LogOut,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  X,
  Tag,
  Trash2,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import {
  Alert,
  Pressable,
  ScrollView,
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { getNativeDemoRoleOptions } from "@/lib/native-demo-role-options";
import { matchesNativeTrainingIdentity, nativeTrainingVault } from "@/lib/training-access";
import { matchesWorkspaceSearch } from "@/lib/workspace-search";
import { cardShadow, colours, screen, typeScale } from "@/lib/theme";

const ALL_TENANT_ROLES = ["owner", "manager", "chef", "staff"] as const;
const ALL_WORKSPACE_ROLES = [...ALL_TENANT_ROLES, "inspector"] as const;

type Tool = [string, string, readonly string[], LucideIcon];
type Group = [string, readonly Tool[]];

const supervisors = ["owner", "manager"] as const;
const kitchen = ["owner", "manager", "chef"] as const;
const groups: readonly Group[] = [
  [
    "Food safety",
    [
      [
        "Recalls and batches",
        "/operations?view=recalls",
        ["owner", "manager", "chef"],
        ShieldCheck,
      ],
      ["Calibration", "/operations?view=calibration", ALL_TENANT_ROLES, ClipboardCheck],
      ["First seven shifts", "/first-week", ["owner", "manager"], BookOpenCheck],
      ["Safe methods", "/safe-methods", ALL_TENANT_ROLES, BookOpenCheck],
      ["Allergen lookup", "/allergens", ALL_TENANT_ROLES, ShieldCheck],
      ["PPDS labels", "/ppds", ALL_TENANT_ROLES, Tag],
      ["Evidence readiness", "/inspection-readiness", ALL_WORKSPACE_ROLES, FileCheck2],
      ["Equipment & QR history", "/assets", ALL_WORKSPACE_ROLES, ScanLine],
    ],
  ],
  [
    "Inventory",
    [
      ["Compare kitchens", "/kitchens", ["owner"], Truck],
      ["Purchase orders", "/orders", ["owner", "manager", "chef"], Truck],
      ["Purchase draft", "/purchasing", ["owner", "manager", "chef"], Truck],
      ["Stock & replenishment", "/stock", ALL_TENANT_ROLES, Boxes],
      ["Supplier review", "/suppliers", ["owner", "manager"], Truck],
      ["Waste records", "/waste", ALL_TENANT_ROLES, Trash2],
    ],
  ],
  [
    "People",
    [
      [
        "My shifts and clock",
        "/operations?view=attendance",
        ["owner", "manager", "staff"],
        ClipboardCheck,
      ],
      ["Training & certificates", "/training", ALL_TENANT_ROLES, GraduationCap],
      ["Staff induction", "/inductions", ALL_TENANT_ROLES, ClipboardCheck],
      ["Fitness to work", "/fitness-to-work", ALL_TENANT_ROLES, HeartPulse],
      ["Staff compliance", "/staff-compliance", ["owner", "manager"], Users],
    ],
  ],
  [
    "Planning & oversight",
    [
      ["Team rota", "/app/rota", supervisors, Users],
      ["Task assignments", "/app/workflows", kitchen, ClipboardCheck],
      ["Routines", "/app/routines", ALL_TENANT_ROLES, ClipboardCheck],
      ["Cleaning setup", "/app/cleaning", supervisors, ClipboardCheck],
      ["Diary sign-off", "/app/diary", supervisors, BookOpenCheck],
      ["Control centre", "/app/control-centre", kitchen, Building2],
      ["AI evidence assistant", "/app/ai-assistant", kitchen, Lightbulb],
      ["Organisation & team", "/app/organisation", supervisors, Users],
      ["Training renewals", "/app/training", supervisors, GraduationCap],
    ],
  ],
  [
    "Kitchen management",
    [
      ["Menu & allergens", "/app/menu", kitchen, Tag],
      ["Recipes", "/app/recipes", kitchen, BookOpenCheck],
      ["Label printing", "/app/labels", kitchen, Tag],
      ["Equipment labels", "/app/assets", kitchen, ScanLine],
      ["Oil checks", "/app/oil", kitchen, ClipboardCheck],
      ["Chemicals", "/app/chemicals", kitchen, ShieldCheck],
      ["Pest control", "/app/pest", kitchen, ShieldCheck],
      ["Supplier updates", "/app/suppliers", supervisors, Truck],
      ["Purchase review", "/app/purchasing", kitchen, Truck],
      ["Stock adjustments", "/app/stock", kitchen, Boxes],
      ["Waste analysis", "/app/waste", supervisors, Trash2],
      ["Batch traceability", "/app/traceability", kitchen, Boxes],
      ["Recall management", "/app/recalls", kitchen, ShieldCheck],
    ],
  ],
  [
    "Compliance & audit",
    [
      ["Compliance profile", "/app/uk-compliance", kitchen, Building2],
      ["HACCP plan", "/app/haccp", kitchen, ShieldCheck],
      ["HACCP flows", "/app/haccp-flows", kitchen, ShieldCheck],
      ["Incident resolution", "/app/incidents", supervisors, FileCheck2],
      ["Complaints", "/app/complaints", kitchen, BellRing],
      ["Expiry dates", "/app/expiry", ALL_TENANT_ROLES, BellRing],
      ["Audit history", "/app/logs", supervisors, FileArchive],
      ["Audits", "/app/audits", supervisors, ClipboardCheck],
      ["Inspection", "/app/inspection", supervisors, ShieldCheck],
    ],
  ],
  [
    "Records & support",
    [
      ["Evidence library", "/documents", ALL_WORKSPACE_ROLES, FileArchive],
      ["Corrective actions", "/actions", ALL_TENANT_ROLES, BellRing],
      ["Incident register", "/incidents?review=1", ["owner", "manager"], FileCheck2],
      ["Compliance coach", "/coach", ["owner", "manager"], Lightbulb],
      ["Switch company or premises", "/workspaces", ALL_TENANT_ROLES, Building2],
      [
        "Dishbee, Dulcis, SkillFinch & Omniqora",
        "/operations?view=partners",
        ["owner", "manager"],
        Building2,
      ],
      ["Business network", "/business-network", ["owner"], Building2],
      ["Billing & subscription", "/billing", ["owner"], CreditCard],
      ["Integration settings", "/app/integrations", supervisors, Building2],
      ["Business services", "/app/add-ons", ["owner"], Building2],
      ["Support centre", "/app/support", ALL_TENANT_ROLES, Lightbulb],
      ["Account preferences", "/app/preferences", ALL_TENANT_ROLES, ShieldCheck],
      ["Account security", "/app/security", ALL_TENANT_ROLES, ShieldCheck],
      ["Sync recovery", "/sync", ALL_WORKSPACE_ROLES, RefreshCw],
      ["Alerts & security", "/settings", ALL_WORKSPACE_ROLES, ShieldCheck],
    ],
  ],
];

export default function More() {
  const open = usePanel();
  const workspace = useSession();
  const { session, workspaceReady, loading, role, serviceStatus } = workspace;
  const { width, fontScale } = useWindowDimensions();
  const wide = Math.min(width, 1024) / Math.max(1, fontScale) >= 680;
  const [query, setQuery] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const { organizationName, locationName } = workspace;
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (workspace.platformRole) return <Redirect href="/platform-access" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;

  const trainingIdentity = getNativeDemoRoleOptions().some((identity) =>
    matchesNativeTrainingIdentity(identity, session.user),
  );

  const switchAccount = (keepTrainingCode = false) => {
    if (signingOutRef.current) return;
    const expectedUser = session.user.id;
    Alert.alert(
      keepTrainingCode ? "Switch demo role?" : "Switch account?",
      "Queued records remain on this device. Sign in with the original account to review or upload them.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: keepTrainingCode ? "Switch role" : "Sign out",
          onPress: () => {
            if (signingOutRef.current) return;
            signingOutRef.current = true;
            setSigningOut(true);
            void (async () => {
              try {
                const { data, error: sessionError } = await supabase.auth.getSession();
                if (sessionError || data.session?.user.id !== expectedUser) {
                  throw new Error("The active account changed.");
                }
                const retain = keepTrainingCode && trainingIdentity;
                if (!retain) nativeTrainingVault.clear();
                const { error } = await supabase.auth.signOut({
                  scope: "local",
                });
                if (error) throw error;
                if (retain) nativeTrainingVault.permitSwitch(expectedUser);
                if (router.canDismiss()) router.dismissAll();
                router.replace("/login");
              } catch {
                nativeTrainingVault.clear();
                Alert.alert(
                  "Could not sign out",
                  "Check your connection and try again. Your queued evidence has not been removed.",
                );
              } finally {
                signingOutRef.current = false;
                setSigningOut(false);
              }
            })();
          },
        },
      ],
    );
  };

  const visibleGroups = groups
    .map(
      ([name, items]) =>
        [
          name,
          items.filter(([label, route, roles]) => {
            if (!role || !roles.includes(role)) return false;
            if (
              role === "inspector" &&
              !inspectorDestination(route, workspace.inspectorScopes, workspace.locationId)
            )
              return false;
            if (
              (route === "/purchasing" || route === "/orders" || route === "/app/purchasing") &&
              !mayOrder(role, workspace.actionPermissions)
            )
              return false;
            return matchesWorkspaceSearch(query, name, label, route);
          }),
        ] as const,
    )
    .filter(([, items]) => items.length > 0);
  const total = visibleGroups.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.eyebrow}>WORKSPACE</Text>
      <Text style={styles.title}>All tools</Text>
      <Text numberOfLines={1} style={styles.workspace}>
        {[organizationName, locationName].filter(Boolean).join(" · ") || "Your Haccora workspace"}
      </Text>
      <View style={styles.search}>
        <Search size={18} color={colours.muted} />
        <TextInput
          accessibilityLabel="Search workspace tools"
          placeholder="Search EHO, allergens, equipment…"
          placeholderTextColor={colours.muted}
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
        />
        {!!query && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear tool search"
            onPress={() => setQuery("")}
            style={styles.clear}
          >
            <X size={18} color={colours.ink} />
          </Pressable>
        )}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
        {total} available tool{total === 1 ? "" : "s"}
      </Text>
      {total === 0 && (
        <View style={{ padding: 20, backgroundColor: colours.card, borderRadius: 18, gap: 10 }}>
          <Text style={styles.intro}>No matching tools for your role. Try a different search.</Text>
          {!!query && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setQuery("")}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={{ fontWeight: "700", fontSize: 16, color: colours.brand }}>
                Show all available tools
              </Text>
            </Pressable>
          )}
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-start" }}>
        {visibleGroups.map(([name, items]) => (
          <View key={name} style={[styles.group, { width: wide ? "49%" : "100%" }]}>
            <Text style={styles.groupTitle}>{name}</Text>
            {items.map(([label, route, , Icon]) => (
              <Pressable
                accessibilityRole="button"
                key={route}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                onPress={() =>
                  route.startsWith("/app/") ? open(route, label) : router.push(route)
                }
              >
                <View style={styles.icon}>
                  <Icon color={colours.brand} size={17} strokeWidth={2.35} />
                </View>
                <Text style={styles.label}>{label}</Text>
                <ChevronRight color={colours.subtle} size={18} />
              </Pressable>
            ))}
          </View>
        ))}
      </View>{" "}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: signingOut, busy: signingOut }}
        disabled={signingOut}
        onPress={() => switchAccount()}
        style={({ pressed }) => [styles.account, pressed && styles.pressed]}
      >
        <LogOut size={18} color={colours.brand} />
        <Text style={styles.label}>
          {signingOut ? "Signing out…" : "Sign out / switch account"}
        </Text>
        <ChevronRight size={18} color={colours.subtle} />
      </Pressable>
      {trainingIdentity && (
        <Pressable
          accessibilityRole="button"
          disabled={signingOut}
          onPress={() => switchAccount(true)}
          style={styles.account}
        >
          <Users size={18} color={colours.brand} />
          <Text style={styles.label}>Switch demo role or business</Text>
          <ChevronRight size={18} color={colours.subtle} />
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, maxWidth: 1024, gap: 10 },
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
  workspace: {
    color: colours.ink,
    fontSize: 12,
    fontWeight: "800",
    marginTop: -5,
  },
  intro: {
    color: colours.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 3,
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    gap: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 14,
    backgroundColor: colours.card,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 14,
    backgroundColor: colours.card,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    minHeight: 48,
    fontSize: typeScale.input,
    color: colours.ink,
  },
  clear: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  resultCount: { color: colours.muted, fontSize: 12, fontWeight: "600" },
  group: {
    ...cardShadow,
    backgroundColor: colours.card,
    borderColor: colours.line,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  groupTitle: {
    backgroundColor: "#f1f1ed",
    color: colours.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.1,
    paddingHorizontal: 13,
    paddingVertical: 8,
    textTransform: "uppercase",
  },
  row: {
    alignItems: "center",
    borderTopColor: colours.line,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 49,
    paddingHorizontal: 12,
  },
  pressed: { backgroundColor: colours.brandSoft },
  icon: {
    alignItems: "center",
    backgroundColor: colours.brandSoft,
    borderRadius: 8,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  label: { color: colours.ink, flex: 1, fontSize: 14, fontWeight: "700" },
});
