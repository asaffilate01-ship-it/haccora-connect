import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import { colours, screen } from "@/lib/theme";

type Priority = { label: string; detail: string; path: string; urgent?: boolean; priority: number };

export default function Coach() {
  const workspace = useSession();
  const { session, workspaceReady, loading, role, serviceStatus } = workspace;
  const { organizationId, locationId } = workspace;
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  if (!organizationId || !locationId) {
    return (
      <View style={styles.page}>
        <Text style={styles.title}>Compliance coach</Text>
        <Text style={styles.intro}>Select a site to review its evidence priorities.</Text>
      </View>
    );
  }
  return (
    <SiteCoach
      key={`${session.user.id}:${organizationId}:${locationId}:${role}`}
      organizationId={organizationId}
      locationId={locationId}
    />
  );
}

function SiteCoach({ organizationId, locationId }: { organizationId: string; locationId: string }) {
  const { role, organizationName, locationName } = useSession();
  const [priorities, setPriorities] = useState<Priority[]>([]);
  const [handover, showHandover] = useState(false);
  const [checks, setChecks] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [day, setDay] = useState(() => operationalDate(new Date(), "Europe/London"));
  const [loadedDay, setLoadedDay] = useState("");
  const [retrievedAt, setRetrievedAt] = useState<Date | null>(null);
  const available = !loading && !error && loadedDay === day;

  const refreshEvidence = useCallback(() => {
    showHandover(false);
    setLoading(true);
    setLoadedDay("");
    setDay(operationalDate(new Date(), "Europe/London"));
    setRefresh((value) => value + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshEvidence();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refreshEvidence();
      });
      const timer = setInterval(() => {
        if (AppState.currentState === "active") {
          setDay(operationalDate(new Date(), "Europe/London"));
        }
      }, 60_000);
      return () => {
        subscription.remove();
        clearInterval(timer);
      };
    }, [refreshEvidence]),
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    setChecks(null);
    setPriorities([]);
    const period = operationalDay(new Date(day + "T12:00:00Z"), "Europe/London");
    const weekStart = operationalDay(
      new Date(operationalDate(new Date(day + "T12:00:00Z"), "Europe/London", -6) + "T12:00:00Z"),
      "Europe/London",
    ).start;
    const thirtyDays = operationalDate(new Date(day + "T12:00:00Z"), "Europe/London", 30);
    const count = { count: "exact" as const, head: true };
    const loadActions = (critical: boolean) => {
      const query = supabase
        .from("corrective_actions")
        .select("id,description,severity,due_at")
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .in("status", ["open", "in_progress"]);
      const bucket = critical
        ? query.eq("severity", "critical")
        : query.neq("severity", "critical");
      return bucket.order("due_at", { ascending: true, nullsFirst: false }).order("id").limit(6);
    };
    const loadTraining = (expired: boolean) => {
      const query = supabase
        .from("training_records")
        .select("id", count)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId);
      return expired
        ? query.lt("certificate_valid_to", day)
        : query.gte("certificate_valid_to", day).lte("certificate_valid_to", thirtyDays);
    };
    void Promise.all([
      supabase
        .from("checks")
        .select("id", count)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .neq("status", "completed")
        .gte("created_at", period.start)
        .lt("created_at", period.end),
      Promise.all([loadActions(true), loadActions(false)]),
      supabase
        .from("temperature_logs")
        .select("id", count)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .in("status", ["out_of_range", "alert"])
        .gte("logged_at", weekStart)
        .lt("logged_at", period.end),
      supabase
        .from("incidents")
        .select("id", count)
        .eq("organization_id", organizationId)
        .eq("location_id", locationId)
        .neq("status", "closed"),
      loadTraining(false),
      loadTraining(true),
    ])
      .then(([openChecks, actions, excursions, incidents, training, expired]) => {
        if (!active) return;
        if (
          openChecks.error ||
          openChecks.count === null ||
          actions.some((bucket) => bucket.error || !bucket.data) ||
          excursions.error ||
          excursions.count === null ||
          incidents.error ||
          incidents.count === null ||
          training.error ||
          training.count === null ||
          expired.error ||
          expired.count === null
        ) {
          setError(true);
          return;
        }
        const next: Priority[] = actions
          .flatMap((bucket) => bucket.data ?? [])
          .map((action) => ({
            label: action.description,
            detail: `${action.severity} corrective action${action.due_at && Date.parse(action.due_at) < Date.now() ? " · overdue" : ""}`,
            priority:
              action.severity === "critical"
                ? 110
                : action.due_at && Date.parse(action.due_at) < Date.now()
                  ? 100
                  : 70,
            path: "/actions",
            urgent:
              action.severity === "critical" ||
              Boolean(action.due_at && new Date(action.due_at) < new Date()),
          }));
        if (excursions.count) {
          next.push({
            label: `Review ${excursions.count} temperature exception${excursions.count === 1 ? "" : "s"}`,
            priority: 85,
            detail: "Review the past seven UK calendar days",
            path: "/temperature",
            urgent: true,
          });
        }
        if (openChecks.count) {
          next.push({
            label: `Complete ${openChecks.count} open check${openChecks.count === 1 ? "" : "s"}`,
            priority: 80,
            detail: "Review records created today",
            path: "/checks",
          });
        }
        if (incidents.count && (role === "owner" || role === "manager")) {
          next.push({
            label: `Review ${incidents.count} open incident${incidents.count === 1 ? "" : "s"}`,
            priority: 65,
            detail: "View open incident register",
            path: "/incidents?review=1",
          });
        }
        if (expired.count) {
          next.push({
            label: `Review ${expired.count} training record(s) with passed expiry dates`,
            priority: 90,
            detail: "Check renewal or replacement evidence in the training register",
            path: "/training",
            urgent: true,
          });
        }
        if (training.count) {
          next.push({
            label: `${training.count} training record${training.count === 1 ? "" : "s"} expire soon`,
            priority: 50,
            detail: "Review certificates due within 30 days",
            path: "/training",
          });
        }
        next.sort((a, b) => b.priority - a.priority);
        setChecks(openChecks.count);
        setPriorities(next.slice(0, 5));
        setRetrievedAt(new Date());
        setLoadedDay(day);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [day, organizationId, locationId, refresh, role]);

  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshEvidence} />}
    >
      <Text style={styles.eyebrow}>COMPLIANCE COACH</Text>
      <Text style={styles.title}>Know what to do next</Text>
      <Text style={styles.intro}>
        Priorities calculated from visible records at this site, using UK dates—not generic advice
        or an official hygiene rating.
      </Text>
      <View style={styles.context}>
        <Text style={styles.contextLabel}>SELECTED KITCHEN</Text>
        <Text style={styles.contextValue}>
          {[organizationName, locationName].filter(Boolean).join(" · ") || "Current selected site"}
        </Text>
        <Text style={styles.cardBody}>
          {available && retrievedAt
            ? `Retrieved ${retrievedAt.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/London",
              })} UK time · ${day}`
            : loading
              ? "Retrieving current evidence…"
              : "Current evidence unavailable"}
        </Text>
      </View>
      <View style={styles.summary}>
        <Text style={styles.summaryValue}>{available ? checks : "—"}</Text>
        <Text style={styles.summaryLabel}>open checks today</Text>
      </View>
      {available && priorities.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: handover }}
            onPress={() => showHandover((v) => !v)}
            style={styles.refresh}
          >
            <Text style={styles.cardTitle}>
              {handover ? "Hide handover" : "Prepare shift handover"}
            </Text>
          </Pressable>
          {handover && (
            <View
              style={{ padding: 18, gap: 12, backgroundColor: colours.brandSoft, borderRadius: 16 }}
            >
              <Text style={{ fontSize: 19, fontWeight: "800", color: colours.ink }}>
                Review with the next shift
              </Text>
              <Text selectable style={{ fontSize: 16, lineHeight: 24, color: colours.ink }}>
                {[
                  day + " · " + (locationName || "Selected kitchen"),
                  ...priorities.map((p, i) => i + 1 + ". " + p.label + " — " + p.detail),
                ].join("\n")}
              </Text>
              <Text style={{ fontSize: 14 }}>
                Up to five current priorities. Open each source below and agree who will follow up.
                This local draft changes no records.
              </Text>
            </View>
          )}
        </>
      )}
      <Text style={styles.section}>PRIORITIES NOW</Text>
      {loading && <ActivityIndicator accessibilityLabel="Loading evidence" />}
      {!loading && !available && (
        <Text accessibilityRole="alert" style={styles.intro}>
          Evidence could not be verified. Refresh before reviewing priorities.
        </Text>
      )}
      {available && priorities.length === 0 && (
        <Text style={styles.intro}>
          No priorities found in this view. Review the underlying records before making decisions.
        </Text>
      )}
      {(available ? priorities : []).map((priority, index) => (
        <Pressable
          key={`${priority.path}-${index}`}
          accessibilityRole="button"
          style={[styles.card, priority.urgent && styles.urgent]}
          onPress={() => router.push(priority.path as never)}
        >
          <View style={[styles.number, priority.urgent && styles.numberUrgent]}>
            <Text style={styles.numberText}>{index + 1}</Text>
          </View>
          <View style={styles.copy}>
            <Text style={styles.cardTitle}>{priority.label}</Text>
            <Text style={styles.cardBody}>{priority.detail}</Text>
          </View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh compliance coach"
        accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading}
        onPress={refreshEvidence}
        style={styles.refresh}
      >
        <Text style={styles.cardTitle}>{error ? "Retry loading" : "Refresh evidence"}</Text>
      </Pressable>
      {(role === "owner" || role === "manager" || role === "chef") && (
        <Pressable
          accessibilityRole="link"
          style={styles.card}
          onPress={async () => {
            try {
              const url = new URL(
                "/app/ai-assistant",
                process.env.EXPO_PUBLIC_WEB_APP_URL || "https://app.haccora.co.uk",
              );
              if (url.protocol !== "https:" || url.username || url.password) throw Error();
              url.searchParams.set("entry", "inspection");
              await Linking.openURL(url.href);
            } catch {
              Alert.alert(
                "Review unavailable",
                "Open the AI evidence assistant in your Haccora web workspace.",
              );
            }
          }}
        >
          <View style={styles.copy}>
            <Text style={styles.cardTitle}>Prepare AI inspection review</Text>
            <Text style={styles.cardBody}>
              Open a suggested question in your signed-in web workspace.
            </Text>
          </View>
        </Pressable>
      )}
      <Text style={styles.disclaimer}>
        Haccora organises evidence. Official guidance and competent food-safety judgement remain
        authoritative.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, gap: 12 },
  eyebrow: { color: colours.brand, fontSize: 11, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: colours.ink, fontSize: 23, fontWeight: "800" },
  intro: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  context: {
    backgroundColor: colours.card,
    borderColor: colours.line,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  contextLabel: { color: colours.muted, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  contextValue: { color: colours.ink, fontSize: 14, fontWeight: "800", marginTop: 3 },
  summary: { backgroundColor: colours.ink, borderRadius: 16, padding: 18 },
  summaryValue: { color: "#fff", fontSize: 28, fontWeight: "900" },
  summaryLabel: { color: "#bbb", fontSize: 12, marginTop: 2 },
  section: { fontSize: 11, fontWeight: "900", letterSpacing: 1.4, marginTop: 8 },
  card: {
    alignItems: "center",
    backgroundColor: colours.card,
    borderColor: colours.line,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14,
  },
  refresh: { alignItems: "center", minHeight: 48, justifyContent: "center", padding: 14 },
  urgent: { borderColor: colours.danger },
  number: {
    alignItems: "center",
    backgroundColor: colours.warningSoft,
    borderRadius: 999,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  numberUrgent: { backgroundColor: colours.dangerSoft },
  numberText: { fontSize: 12, fontWeight: "900" },
  copy: { flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: "800" },
  cardBody: { color: colours.muted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  arrow: { fontSize: 22 },
  disclaimer: { color: colours.muted, fontSize: 11, lineHeight: 16, marginTop: 8 },
});
