import { useRef, useState } from "react";
import { Redirect } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { enqueue } from "@/lib/offline-queue";
import { useSession } from "@/lib/session";
import { PendingChecks } from "@/components/PendingChecks";
import { CHECK_KINDS, parseCheckDraft } from "../../shared/check-evidence";

export default function Checks() {
  const workspace = useSession();
  const { session, workspaceReady, organizationId, locationId, role, loading, serviceStatus } =
    workspace;
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (!organizationId || !locationId)
    return <Text style={styles.page}>Select a premises before recording checks.</Text>;
  return <SiteChecks key={`${session.user.id}:${organizationId}:${locationId}:${role}`} />;
}

export function SiteChecks() {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<string>("daily");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { session, workspaceReady, organizationId, locationId, role, serviceStatus } = useSession();
  const pending = useRef(false);
  const save = async () => {
    if (pending.current || role === "inspector") return;
    if (
      !session ||
      !workspaceReady ||
      !organizationId ||
      !locationId ||
      serviceStatus !== "active" ||
      !title.trim()
    )
      return;
    let draft;
    try {
      draft = parseCheckDraft(title, kind, note);
    } catch {
      Alert.alert("Check details invalid", "Enter a title, category and optional note.");
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      await enqueue("checks", {
        user_id: session.user.id,
        organization_id: organizationId,
        location_id: locationId,
        ...draft,
        status: "completed",
        completed_at: new Date().toISOString(),
      });
      setTitle("");
      setNote("");
      Alert.alert(
        "Queued on this device",
        "Server sync is not yet confirmed. Do not enter the same check again.",
      );
    } catch {
      Alert.alert(
        "Not saved",
        "Check your account and device storage, then retry. Your entries have been kept.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {session && organizationId && locationId && (
        <PendingChecks
          organizationId={organizationId}
          locationId={locationId}
          actor={session.user.id}
          active={serviceStatus === "active" && role !== "inspector"}
        />
      )}
      <Text style={styles.label}>NEW COMPLETED CHECK · CATEGORY</Text>
      <View style={styles.categories}>
        {CHECK_KINDS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: kind === value, disabled: busy }}
            disabled={busy}
            onPress={() => setKind(value)}
            style={[styles.category, kind === value && styles.selected]}
          >
            <Text style={kind === value ? styles.buttonText : styles.categoryText}>{value}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>CHECK</Text>
      <TextInput
        editable={!busy}
        accessibilityLabel="Check title"
        value={title}
        onChangeText={setTitle}
        maxLength={160}
        placeholder="Opening inspection"
        style={styles.input}
      />
      <Text style={styles.label}>NOTE</Text>
      <TextInput
        editable={!busy}
        accessibilityLabel="Evidence note"
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
        placeholder="Optional evidence note"
        style={[styles.input, { minHeight: 100 }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy || !title.trim(), busy }}
        disabled={busy || !title.trim()}
        onPress={save}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{busy ? "Saving…" : "Complete check"}</Text>
      </Pressable>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, gap: 10 },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  category: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#aaa",
  },
  selected: { backgroundColor: "#bd2b1b", borderColor: "#bd2b1b" },
  categoryText: { color: "#333", fontWeight: "700" },
  label: { marginTop: 10, fontSize: 11, color: "#666", fontWeight: "800", letterSpacing: 1.5 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  button: {
    marginTop: 18,
    backgroundColor: "#bd2b1b",
    minHeight: 48,
    borderRadius: 24,
    padding: 15,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "800" },
});
