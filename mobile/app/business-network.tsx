import { useCallback } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { ComplianceCard } from "@/components/compliance-list";
import { decodeBusinessNetwork, networkTotals } from "@/lib/business-network";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen, typeScale } from "@/lib/theme";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";

const modeName = (mode: "managed" | "independent") =>
  mode === "managed" ? "Centrally managed" : "Self-managed";

export default function BusinessNetworkScreen() {
  const workspace = useSession();
  const { session, workspaceReady, organizationId, organizationName, role } = workspace;
  const { serviceStatus, loading } = workspace;
  if (loading) return <ActivityIndicator accessibilityLabel="Loading workspace" />;
  if (
    !session ||
    !workspaceReady ||
    !organizationId ||
    role !== "owner" ||
    serviceStatus !== "active"
  ) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.title}>Business network</Text>
        <Text style={styles.body}>An active business owner account is required.</Text>
      </ScrollView>
    );
  }
  return (
    <NetworkView
      key={`${session.user.id}:${organizationId}:${role}`}
      userId={session.user.id}
      organizationId={organizationId}
      organizationName={organizationName}
    />
  );
}

function NetworkView({
  userId,
  organizationId,
  organizationName,
}: {
  userId: string;
  organizationId: string;
  organizationName: string | null;
}) {
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      const { data, error } = await supabase.rpc("get_my_business_network");
      const auth = await supabase.auth.getSession();
      if (!isCurrent() || error || auth.error || auth.data.session?.user.id !== userId) {
        throw new Error("Network summary unavailable");
      }
      return decodeBusinessNetwork(data, organizationId);
    },
    [organizationId, userId],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const totals = data ? networkTotals(data) : null;

  return (
    <ScrollView style={styles.canvas} contentContainerStyle={styles.page}>
      <Text style={styles.eyebrow}>HEAD OFFICE</Text>
      <Text style={styles.title}>Business network</Text>
      <Text style={styles.body}>
        {organizationName ?? "Current business"} · Read-only network summaries.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: status === "loading" }}
        onPress={refresh}
        style={styles.button}
      >
        <Text style={styles.buttonText}>
          {status === "error" ? "Retry loading" : "Refresh network"}
        </Text>
      </Pressable>
      {status === "loading" && <ActivityIndicator accessibilityLabel="Loading network evidence" />}
      {status === "error" && (
        <ComplianceCard
          title="Network unavailable"
          detail="No totals are shown until the current workspace summary can be verified."
        />
      )}
      {status === "ready" && data && totals && (
        <>
          <Text style={styles.body}>
            UK reporting day: {data.day} · Updated{" "}
            {new Date(data.asOf).toLocaleTimeString("en-GB", { timeZone: "Europe/London" })}
          </Text>
          <ComplianceCard
            title={totals.unavailable ? "Known premises (partial)" : "Visible active premises"}
            detail={`${totals.ownPremises} own · ${totals.linkedPremises} linked premises`}
            status={<Text style={styles.number}>{totals.visiblePremises}</Text>}
          />
          {totals.unavailable > 0 && (
            <Text style={styles.warning}>
              {totals.unavailable} linked summaries unavailable. Totals exclude those businesses.
            </Text>
          )}
          <ComplianceCard
            title={totals.unavailable ? "Known open actions (partial)" : "Visible open actions"}
            detail={`${totals.ownOpenActions} own · ${totals.linkedOpenActions} linked actions`}
            status={
              <Text style={styles.number}>{totals.ownOpenActions + totals.linkedOpenActions}</Text>
            }
          />
          <Text style={styles.section}>Company branches</Text>
          {data.branches.length === 0 && (
            <Text style={styles.body}>No active company premises.</Text>
          )}
          {data.branches.map((branch) => (
            <ComplianceCard
              key={branch.id}
              title={branch.name}
              detail={[
                branch.openChecks + " recorded open checks",
                branch.temperatureExceptions + " temperature exceptions today",
                branch.openActions + " open actions",
              ].join(" · ")}
            />
          ))}
          <Text style={styles.section}>Franchise relationships</Text>
          {data.headquarters && (
            <ComplianceCard
              title={"Head office: " + data.headquarters.name}
              detail={modeName(data.headquarters.mode)}
            />
          )}
          {data.franchisees.map((franchise) => (
            <ComplianceCard
              key={franchise.id}
              title={franchise.name}
              detail={
                modeName(franchise.mode) +
                (franchise.available
                  ? ` · ${franchise.activePremises} sites · ${franchise.openActions} actions`
                  : " · Summary unavailable")
              }
            />
          ))}
          {!data.headquarters && data.franchisees.length === 0 && (
            <Text style={styles.body}>No approved franchise relationships.</Text>
          )}
          <ComplianceCard
            title="Pending invitations"
            detail="Create, accept or revoke relationships in the web organisation workspace."
            status={<Text style={styles.number}>{data.pendingInvitations}</Text>}
          />
        </>
      )}
      <Text style={styles.body}>
        These are visible evidence counts, not compliance ratings or billable location allowances.
        A franchise link does not grant access to another company's records.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, gap: 12 },
  eyebrow: { color: colours.brand, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: colours.ink, fontSize: typeScale.title, fontWeight: "900" },
  body: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  section: { color: colours.ink, fontSize: 16, fontWeight: "800", marginTop: 8 },
  number: { color: colours.ink, fontSize: 22, fontWeight: "900" },
  warning: { color: colours.warning, fontSize: 13, lineHeight: 19 },
  button: {
    backgroundColor: colours.card,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 12,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: colours.brand, fontSize: 14, fontWeight: "800" },
});
