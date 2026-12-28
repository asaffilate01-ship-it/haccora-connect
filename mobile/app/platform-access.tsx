import { useCallback, useState } from "react";
import { platformSummary } from "@/lib/platform-summary";
import * as Linking from "expo-linking";
import { Redirect, useFocusEffect } from "expo-router";
import { Alert, AppState, ScrollView, Pressable, StyleSheet, Text, View } from "react-native";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";

const webAppUrl = (process.env.EXPO_PUBLIC_WEB_APP_URL || "https://app.haccora.co.uk").replace(
  /\/$/,
  "",
);

export default function PlatformAccess() {
  const { session, platformRole, loading } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!platformRole) return <Redirect href="/" />;

  return (
    <PlatformSnapshot
      key={session.user.id + ":" + platformRole}
      actor={session.user.id}
      role={platformRole}
    />
  );
}

function PlatformSnapshot({ actor, role }: { actor: string; role: string }) {
  const [summary, setSummary] = useState<ReturnType<typeof platformSummary> | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, refresh] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let generation = 0;
      const load = async () => {
        const token = ++generation;
        setSummary(null);
        setFailed(false);
        try {
          const current = await supabase.auth.getSession();
          if (current.error || current.data.session?.user.id !== actor) throw Error();
          const result = await supabase.rpc("get_platform_dashboard");
          if (result.error || token !== generation) throw Error();
          const context = await supabase.rpc("get_my_platform_context");
          const end = await supabase.auth.getSession();
          if (context.error || end.error || end.data.session?.user.id !== actor) throw Error();
          if (token === generation) setSummary(platformSummary(role, context.data, result.data));
        } catch {
          if (token === generation) setFailed(true);
        }
      };
      if (AppState.currentState === "active") void load();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") void load();
        else {
          generation++;
          setSummary(null);
        }
      });
      return () => {
        generation++;
        sub.remove();
        setSummary(null);
      };
    }, [actor, role, reload]),
  );
  const openConsole = async (path: string) => {
    try {
      const url = new URL(webAppUrl);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        url.pathname !== "/"
      )
        throw Error();
      await Linking.openURL(url.origin + path);
    } catch {
      Alert.alert("Web console unavailable", "Open haccora.co.uk/platform in your browser.");
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.eyebrow}>HACCORA UK · PLATFORM</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {role === "platform_owner"
          ? "Business overview"
          : role === "platform_support"
            ? "Support operations"
            : "Platform assurance"}
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.body}>
        {failed
          ? "Access or totals could not be confirmed. Refresh or sign in again."
          : summary
            ? "Updated " + new Date(summary.generatedAt).toLocaleString("en-GB")
            : "Checking access and loading totals…"}
      </Text>
      {summary && (
        <View style={styles.roleCard}>
          {summary.metrics.map((m) => (
            <View key={m.label} style={styles.row}>
              <Text style={[styles.body, { flex: 1 }]}>{m.label}</Text>
              <Text style={styles.role}>{m.value.toLocaleString("en-GB")}</Text>
            </View>
          ))}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => refresh((i) => i + 1)}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>Refresh totals</Text>
      </Pressable>
      <Text style={styles.body}>
        Use the secure web console for account changes and audit details.
      </Text>
      <Text style={styles.body}>Tenant food-safety evidence remains isolated by RLS.</Text>
      <Pressable
        accessibilityRole="link"
        onPress={() => void openConsole("/platform")}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>Open web console</Text>
      </Pressable>
      {summary && role === "platform_support" && (
        <Pressable
          accessibilityRole="link"
          onPress={() => void openConsole("/platform-support")}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>Open support cases</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={async () => {
          try {
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) throw error;
          } catch {
            Alert.alert("Sign out failed", "Try again before leaving this device.");
          }
        }}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingVertical: 8, alignItems: "center" },
  page: { backgroundColor: "#fff", flexGrow: 1, gap: 14, justifyContent: "center", padding: 24 },
  eyebrow: { color: "#c8102e", fontSize: 11, fontWeight: "900", letterSpacing: 1.6 },
  title: { color: "#111", fontSize: 24, fontWeight: "900", lineHeight: 30 },
  body: { color: "#555", fontSize: 14, lineHeight: 21 },
  roleCard: { backgroundColor: "#f5f5f5", borderRadius: 14, gap: 5, marginTop: 4, padding: 16 },
  roleLabel: { color: "#777", fontSize: 10, fontWeight: "900", letterSpacing: 1.2 },
  role: { color: "#111", fontSize: 15, fontWeight: "800", textTransform: "capitalize" },
  primary: { alignItems: "center", backgroundColor: "#c8102e", borderRadius: 24, padding: 15 },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "900" },
  secondary: {
    alignItems: "center",
    borderColor: "#d8d8d8",
    borderRadius: 24,
    borderWidth: 1,
    padding: 14,
  },
  secondaryText: { color: "#222", fontSize: 14, fontWeight: "800" },
});
