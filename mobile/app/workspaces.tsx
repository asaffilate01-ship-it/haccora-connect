import { Redirect, router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { ComplianceCard } from "@/components/compliance-list";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen, typeScale } from "@/lib/theme";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { decodeWorkspaceChoices, type WorkspaceChoice } from "@/lib/workspace-selection";

export default function Workspaces() {
  const workspace = useSession();
  const { session, workspaceReady, loading, serviceStatus, role, platformRole } = workspace;
  if (loading) return <Text style={styles.message}>Checking the selected workspace…</Text>;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (role === "inspector" || platformRole) return <Redirect href="/" />;
  return (
    <WorkspaceChoices
      key={session.user.id + ":" + workspace.organizationId + ":" + workspace.locationId}
      userId={session.user.id}
    />
  );
}

function WorkspaceChoices({ userId }: { userId: string }) {
  const { organizationId, locationId, switchWorkspace } = useSession();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      const { data, error } = await supabase.rpc("get_my_workspace_choices");
      const auth = await supabase.auth.getSession();
      if (!isCurrent() || error || auth.error || auth.data.session?.user.id !== userId) {
        throw new Error("Workspace choices unavailable");
      }
      return decodeWorkspaceChoices(data);
    },
    [userId],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const choose = async (choice: WorkspaceChoice) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await switchWorkspace(choice);
      if (router.canDismiss()) router.dismissAll();
      router.replace("/");
    } catch {
      setError("Selection not confirmed. Reconnect and check your workspace before recording.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Choose company and premises</Text>
      <Text style={styles.message}>
        Only active memberships are shown. Queued evidence stays with its original kitchen and
        account.
      </Text>
      {status === "loading" && <Text style={styles.message}>Loading available workplaces…</Text>}
      {status === "error" && (
        <ComplianceCard title="Workspace list unavailable" detail="Reconnect and retry." />
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.message}>
          {error}
        </Text>
      )}
      {status === "ready" && data.length === 0 && (
        <Text style={styles.message}>No active memberships with an available premises.</Text>
      )}
      {status === "ready" &&
        data.map((choice) => {
          const selected =
            choice.organization_id === organizationId && choice.location_id === locationId;
          return (
            <Pressable
              key={choice.organization_id + ":" + choice.location_id}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: busy || selected }}
              disabled={busy || selected}
              onPress={() => void choose(choice)}
              style={[styles.choice, selected && styles.selected]}
            >
              <Text style={styles.company}>{choice.organization_name}</Text>
              <Text style={styles.message}>
                {choice.location_name} · {choice.role}
                {selected ? " · Current" : ""}
              </Text>
            </Pressable>
          );
        })}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={refresh}
        style={styles.choice}
      >
        <Text style={styles.company}>Refresh authorised workspaces</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...screen, gap: 12 },
  title: { fontSize: typeScale.title, color: colours.ink, fontWeight: "900" },
  message: { fontSize: 13, color: colours.muted, lineHeight: 19, padding: 4 },
  company: { fontSize: 16, color: colours.ink, fontWeight: "800" },
  choice: {
    padding: 14,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: colours.card,
  },
  selected: { borderColor: colours.brand, backgroundColor: colours.brandSoft },
});
