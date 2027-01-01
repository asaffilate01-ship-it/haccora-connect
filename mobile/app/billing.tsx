import { usePanel } from "@/lib/use-panel";
import { Redirect } from "expo-router";
import { CreditCard, ChevronRight, Mail } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/lib/session";
import { colours } from "@/lib/theme";

export default function Billing() {
  const openPanel = usePanel();
  const { role, organizationName, loading, session, workspaceReady, platformRole } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (platformRole) return <Redirect href="/platform-access" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (role !== "owner") return <Redirect href="/more" />;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.icon}>
        <CreditCard color={colours.brand} size={26} />
      </View>
      <Text style={styles.eyebrow}>OWNER BILLING</Text>
      <Text style={styles.title}>Billing & subscription</Text>
      <Text style={styles.body}>
        {organizationName ? `${organizationName}'s` : "Your"} billing details open here. Confirm the
        company before changing a plan. If a payment has failed, existing access continues during
        the stated grace period while new users and premises remain blocked.
      </Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => openPanel("/app/billing", "Billing")}
        style={styles.primary}
      >
        <ChevronRight color="#fff" size={17} />
        <Text style={styles.primaryText}>Open secure billing</Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        onPress={() => openPanel("/app/support", "Billing support")}
        style={styles.secondary}
      >
        <Mail color={colours.ink} size={16} />
        <Text style={styles.secondaryText}>Contact billing support</Text>
      </Pressable>
      <Text style={styles.note}>
        Haccora retains your food-safety records if access is restricted. Payment recovery is
        confirmed by Stripe before access is restored automatically.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: colours.canvas,
    flexGrow: 1,
    gap: 13,
    justifyContent: "center",
    padding: 24,
  },
  icon: {
    alignItems: "center",
    backgroundColor: colours.brandSoft,
    borderRadius: 16,
    height: 56,
    justifyContent: "center",
    width: 56,
  },
  eyebrow: { color: colours.brand, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: colours.ink, fontSize: 22, fontWeight: "900", lineHeight: 28 },
  body: { color: colours.muted, fontSize: 12.5, lineHeight: 19 },
  primary: {
    alignItems: "center",
    backgroundColor: colours.brand,
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 5,
    padding: 14,
  },
  primaryText: { color: "#fff", fontSize: 13, fontWeight: "900" },
  secondary: {
    alignItems: "center",
    borderColor: colours.line,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    padding: 13,
  },
  secondaryText: { color: colours.ink, fontSize: 12, fontWeight: "800" },
  note: { color: colours.muted, fontSize: 10.5, lineHeight: 16, marginTop: 2 },
});
