import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen } from "@/lib/theme";
import { weekTips } from "@/lib/first-week";
const destinations = [
  "/workspaces",
  "/assets",
  "/temperature",
  "/cleaning",
  "/suppliers",
  "/actions",
  "/inspection-readiness",
] as const;
export default function FirstWeek() {
  const {
    loading,
    workspaceReady,
    serviceStatus,
    role,
    organizationId,
    session,
    locationName,
    locationId,
  } = useSession();
  if (loading) return null;
  if (
    !session ||
    !organizationId ||
    !locationId ||
    !workspaceReady ||
    serviceStatus !== "active" ||
    (role !== "owner" && role !== "manager")
  )
    return <Redirect href="/dashboard" />;
  return (
    <Guide
      key={[session.user.id, organizationId, locationId].join(":")}
      actor={session.user.id}
      org={organizationId}
      name={locationName || "Current kitchen"}
    />
  );
}
function Guide({ actor, org, name }: { actor: string; org: string; name: string }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const load = useCallback(
    async (enable?: boolean) => {
      const ticket = ++version.current;
      setBusy(true);
      setMessage("");
      try {
        const { data, error } = await supabase.rpc("my_trial_tips", {
          p_org: org,
          p_actor: actor,
          ...(typeof enable === "boolean" ? { p_enable: enable } : {}),
        });
        if (version.current !== ticket) return;
        if (error || typeof data !== "boolean" || (enable !== undefined && data !== enable))
          throw Error();
        setChoice(data);
        setMessage(
          data ? "Preference saved. Delivery depends on the email service." : "Email tips are off.",
        );
      } catch {
        if (version.current === ticket) {
          setChoice(null);
          setMessage(
            "Preference unconfirmed. Check connection, approved trial dates and notification settings.",
          );
        }
      } finally {
        if (version.current === ticket) setBusy(false);
      }
    },
    [org, actor],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        version.current++;
      };
    }, [load]),
  );
  return (
    <ScrollView contentContainerStyle={[screen, { gap: 16 }]}>
      <Text style={s.title}>Your first seven shifts</Text>
      <Text>
        {name} · Check the site before recording anything. Use the web workspace for team
        invitations and printing.
      </Text>
      <View style={s.panel}>
        <Text style={s.title}>Optional email tips</Text>
        <Text>
          Up to one setup email per day during the first seven days of an approved business trial.
          Email notifications must be enabled. Stop here at any time.
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={s.button}
          onPress={() => void load(choice === null ? undefined : !choice)}
        >
          <Text style={s.cta}>
            {busy
              ? "Checking…"
              : choice === null
                ? "Reload preference"
                : choice
                  ? "Stop email tips"
                  : "Email me setup tips"}
          </Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite">{message}</Text>
      </View>
      {weekTips.map(([title, detail], i) => (
        <View key={title} style={s.panel}>
          <Text>Day {i + 1}</Text>
          <Text style={s.title}>{title}</Text>
          <Text>{detail}</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={"Open task for " + title}
            style={s.button}
            onPress={() => router.push(destinations[i])}
          >
            <Text style={s.cta}>Open task →</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  panel: { padding: 16, borderRadius: 18, gap: 10, backgroundColor: colours.brandSoft },
  title: { fontWeight: "700", fontSize: 21, color: colours.ink },
  button: {
    minHeight: 52,
    backgroundColor: colours.ink,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  cta: { fontWeight: "700", color: "white", fontSize: 16 },
});
