import { Redirect, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSession } from "@/lib/session";
import { screen, colours } from "@/lib/theme";
import { comparison, kitchenText } from "@/lib/kitchens";
import { supabase } from "@/lib/supabase";

export default function Kitchens() {
  const { session, organizationId, workspaceReady, serviceStatus, role, loading } = useSession();
  if (loading) return null;
  if (
    !workspaceReady ||
    !organizationId ||
    !session ||
    serviceStatus !== "active" ||
    role !== "owner"
  )
    return <Redirect href="/dashboard" />;
  return (
    <Report key={organizationId + session.user.id} actor={session.user.id} org={organizationId} />
  );
}
function Report({ org, actor }: { org: string; actor: string }) {
  const [report, setReport] = useState<ReturnType<typeof comparison> | null>(null);
  const [message, setMessage] = useState("Comparing kitchens…");
  const [revision, reload] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setReport(null);
      setMessage("Comparing kitchens…");
      async function load() {
        try {
          const { data, error } = await supabase.rpc("owner_kitchens", {
            p_org: org,
            p_actor: actor,
          });
          if (!active) return;
          if (error) throw error;
          const result = comparison(data, org, actor);
          setReport(result);
          setMessage(result.sites.length ? "" : "No visible active kitchens.");
        } catch {
          if (active)
            setMessage("Comparison unavailable. Check owner access, connection and kitchen setup.");
        }
      }
      void load();
      return () => {
        active = false;
      };
    }, [org, actor, revision]),
  );
  return (
    <ScrollView contentContainerStyle={[screen, { gap: 14 }]}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: colours.ink }}>Compare kitchens</Text>
      <Text>
        Today’s recorded checks and all visible open orders and high severity incidents. Sites with
        the most incidents appear first.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => reload((v) => v + 1)}
        style={{
          backgroundColor: colours.ink,
          borderRadius: 14,
          minHeight: 52,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text style={{ color: "white", fontWeight: "700" }}>Refresh comparison</Text>
      </Pressable>
      {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
      {report && (
        <>
          <Text>
            {new Date(report.asOf).toLocaleString("en-GB", { timeZone: "Europe/London" })} UK time
          </Text>
          {report.sites.map((s) => (
            <View
              key={s.id}
              style={{ borderRadius: 15, backgroundColor: colours.brandSoft, padding: 16, gap: 8 }}
            >
              <Text style={{ fontSize: 19, fontWeight: "700" }}>{s.name}</Text>
              <Text style={{ fontSize: 16, lineHeight: 24 }}>{kitchenText(s)}</Text>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
