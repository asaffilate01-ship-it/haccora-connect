import { inspectorDestination } from "@/lib/inspector-access";
import { router, usePathname } from "expo-router";
import {
  Bell,
  ClipboardCheck,
  Ellipsis,
  FileCheck2,
  LayoutDashboard,
  Plus,
  ScanLine,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { colours, typeScale } from "@/lib/theme";

type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  primary?: boolean;
};

const operationsItems: NavItem[] = [
  { label: "Today", path: "/dashboard", icon: LayoutDashboard },
  { label: "Checks", path: "/checks", icon: ClipboardCheck },
  { label: "Log", path: "/quick-log", icon: Plus, primary: true },
  { label: "Alerts", path: "/alerts", icon: Bell },
  { label: "More", path: "/more", icon: Ellipsis },
];

const inspectorItems: NavItem[] = [
  { label: "Evidence", path: "/inspection-readiness", icon: FileCheck2 },
  { label: "Equipment", path: "/assets", icon: ScanLine },
  { label: "More", path: "/more", icon: Ellipsis },
];

export function BottomNav() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const {
    role,
    inspectorScopes,
    locationId,
    loading,
    workspaceReady,
    platformRole,
    serviceStatus,
    session,
  } = useSession();
  if (loading || !workspaceReady) return null;
  if (!session || platformRole || serviceStatus !== "active") return null;
  if (
    [
      "/",
      "/practice",
      "/login",
      "/onboarding",
      "/forgot-password",
      "/reset-password",
      "/platform-access",
      "/account-status",
    ].includes(pathname)
  ) {
    return null;
  }
  const roleItems = role === "inspector" ? inspectorItems : operationsItems;
  const items = roleItems.filter(
    (item) => role !== "inspector" || inspectorDestination(item.path, inspectorScopes, locationId),
  );
  return (
    <View
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(insets.bottom, 7),
          paddingLeft: Math.max(5, insets.left),
          paddingRight: Math.max(5, insets.right),
        },
      ]}
      accessibilityRole="tablist"
    >
      {items.map((item) => {
        const active =
          pathname === item.path ||
          (item.path === "/quick-log" &&
            ["/temperature", "/goods-in", "/cleaning", "/diary", "/scan-asset"].includes(
              pathname,
            )) ||
          (item.path === "/more" &&
            role !== "inspector" &&
            (pathname === "/assets" || pathname.startsWith("/assets/"))) ||
          (item.path === "/more" &&
            !items.some((entry) => entry.path === pathname) &&
            [
              "/stock",
              "/operations",
              "/orders",
              "/purchasing",
              "/suppliers",
              "/coach",
              "/kitchens",
              "/billing",
              "/first-week",
              "/settings",
              "/workspaces",
              "/training",
              "/documents",
              "/waste",
              "/safe-methods",
              "/ppds",
              "/allergens",
              "/staff-compliance",
              "/fitness-to-work",
              "/inductions",
              "/sync",
              "/actions",
              "/incidents",
              "/business-network",
              "/inspection-readiness",
            ].includes(pathname)) ||
          (item.path === "/assets" && pathname.startsWith("/assets/"));
        const Icon = item.icon;
        return (
          <Pressable
            key={item.path}
            accessibilityLabel={item.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={4}
            onPress={() => {
              if (pathname !== item.path) router.replace(item.path);
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View
              style={[styles.icon, active && styles.iconActive, item.primary && styles.primaryIcon]}
            >
              <Icon
                color={item.primary ? "#ffffff" : active ? colours.brand : colours.muted}
                size={item.primary ? 23 : 20}
                strokeWidth={active || item.primary ? 2.7 : 2.1}
              />
            </View>
            <Text
              style={[
                styles.label,
                active && styles.labelActive,
                item.primary && styles.primaryLabel,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignSelf: "center",
    backgroundColor: colours.card,
    borderTopColor: colours.line,
    borderTopWidth: 1,
    bottom: 0,
    flexDirection: "row",
    maxWidth: 760,
    paddingHorizontal: 5,
    paddingTop: 7,

    width: "100%",
  },
  item: { alignItems: "center", flex: 1, gap: 2, minHeight: 54 },
  pressed: { opacity: 0.7 },
  icon: { alignItems: "center", borderRadius: 10, height: 29, justifyContent: "center", width: 36 },
  iconActive: { backgroundColor: colours.brandSoft },
  primaryIcon: {
    backgroundColor: colours.brand,
    borderRadius: 18,
    height: 36,
    marginTop: -13,
    width: 48,
  },
  label: {
    textAlign: "center",
    color: colours.muted,
    fontSize: typeScale.caption,
    fontWeight: "700",
  },
  labelActive: { color: colours.ink, fontWeight: "900" },
  primaryLabel: { color: colours.brand, fontWeight: "900", marginTop: -1 },
});
