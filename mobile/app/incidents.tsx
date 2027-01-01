import * as ImagePicker from "expo-image-picker";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { uploadEvidence } from "@/lib/evidence-upload";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { readEvidencePages } from "@/lib/evidence-pages";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { colours, screen } from "@/lib/theme";

export default function Incidents() {
  const {
    session,
    organizationId,
    locationId,
    actionPermissions,
    loading,
    role,
    workspaceReady,
    serviceStatus,
  } = useSession();
  const { review } = useLocalSearchParams<{ review?: string }>();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady || !organizationId || !locationId) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (review === "1") {
    if (role !== "owner" && role !== "manager") return <Redirect href="/more" />;
    return (
      <IncidentReview
        key={`${session.user.id}:${organizationId}:${locationId}:${role}`}
        organizationId={organizationId}
        locationId={locationId}
      />
    );
  }
  if (!actionPermissions.includes("incidents.report")) return <Redirect href="/more" />;
  const capture = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return Alert.alert("Camera permission required");
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.75 });
    if (!result.canceled) setPhoto(result.assets[0]);
  };
  const submit = async () => {
    if (!organizationId || title.trim().length < 3) return;
    setBusy(true);
    try {
      const evidence: unknown[] = [];
      if (photo) {
        const document = await uploadEvidence({
          uri: photo.uri,
          fileName: photo.fileName ?? "incident.jpg",
          mimeType: photo.mimeType ?? "image/jpeg",
          organizationId,
          locationId,
          userId: session.user.id,
          title: `Incident: ${title}`,
          category: "incident",
        });
        evidence.push({ document_id: document.id, storage_path: document.storage_path });
      }
      const { error } = await (supabase as any).from("incidents").insert({
        organization_id: organizationId,
        location_id: locationId,
        user_id: session.user.id,
        kind: "food_safety",
        severity,
        title: title.trim(),
        description: description.trim() || null,
        status: "open",
        evidence,
      });
      if (error) throw error;
      Alert.alert("Incident recorded", "Managers have a persistent record and evidence trail.", [
        { text: "Done", onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert(
        "Could not record incident",
        error instanceof Error ? error.message : "Unknown error",
      );
    }
    setBusy(false);
  };
  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.eyebrow}>SPEAK UP</Text>
      <Text style={styles.title}>Report incident</Text>
      <Text style={styles.intro}>
        Use specific facts. Do not include unnecessary health or personal data.
      </Text>
      <Text style={styles.label}>Title</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        maxLength={160}
        style={styles.input}
        accessibilityLabel="Incident title"
        placeholder="What happened?"
      />
      <Text style={styles.label}>Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        maxLength={2000}
        multiline
        style={[styles.input, styles.area]}
        accessibilityLabel="Incident description"
        placeholder="Immediate action, affected product, lot or area"
      />
      <Text style={styles.label}>Severity</Text>
      <ScrollView horizontal contentContainerStyle={styles.severities}>
        {["low", "medium", "high", "critical"].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: severity === value }}
            onPress={() => setSeverity(value)}
            style={[styles.chip, severity === value && styles.chipActive]}
          >
            <Text style={severity === value ? styles.chipActiveText : styles.chipText}>
              {value}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void capture()}>
        <Text style={styles.secondaryText}>
          {photo ? "Photo attached — retake" : "Attach photo evidence"}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy || title.trim().length < 3, busy }}
        disabled={busy || title.trim().length < 3}
        style={[styles.primary, (busy || title.trim().length < 3) && styles.disabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.primaryText}>{busy ? "Recording…" : "Record incident"}</Text>
      </Pressable>
    </ScrollView>
  );
}
type ReviewIncident = { id: string; title: string; severity: string; status: string };

const reviewPageSize = 25;

function isUrgentIncident(record: ReviewIncident): boolean {
  return record.severity === "critical" || record.severity === "high";
}

function IncidentReview({
  organizationId,
  locationId,
}: {
  organizationId: string;
  locationId: string;
}) {
  const { organizationName, locationName } = useSession();
  const [filter, setFilter] = useState<"all" | "urgent">("all");
  const [limit, setLimit] = useState(reviewPageSize);
  const load = useCallback(
    (isCurrent: () => boolean) =>
      readEvidencePages<ReviewIncident>(
        (from, to) =>
          supabase
            .from("incidents")
            .select("id,title,severity,status", { count: "exact" })
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .neq("status", "closed")
            .order("created_at", { ascending: false })
            .order("id")
            .range(from, to),
        (record) => record.id,
        isCurrent,
      ),
    [organizationId, locationId],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const records = status === "ready" ? data : [];
  const urgent = records.filter(isUrgentIncident);
  const ordered = [...urgent, ...records.filter((record) => !isUrgentIncident(record))];
  const filtered = filter === "urgent" ? urgent : ordered;
  const visible = filtered.slice(0, limit);

  const selectFilter = (next: "all" | "urgent") => {
    setFilter(next);
    setLimit(reviewPageSize);
  };

  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={status === "loading"} onRefresh={refresh} />}
    >
      <Text style={styles.eyebrow}>INCIDENT REGISTER</Text>
      <Text style={styles.title}>Open incidents</Text>
      <Text style={styles.label}>
        {[organizationName, locationName].filter(Boolean).join(" · ") || "Selected site"}
      </Text>
      <Text style={styles.intro}>
        Review visible open incidents at this site. Resolve and close records in More → Incident
        resolution.
      </Text>
      {status === "loading" && <Text style={styles.intro}>Loading incident evidence…</Text>}
      {status === "error" && (
        <Text accessibilityRole="alert" style={styles.intro}>
          Incident evidence unavailable. Refresh before making decisions.
        </Text>
      )}
      {status === "ready" && (
        <View style={styles.reviewCard}>
          <Text style={styles.label}>Review queue</Text>
          <Text style={styles.intro}>High and critical incidents appear first.</Text>
          <View style={styles.filters}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filter === "all" }}
              style={[styles.chip, filter === "all" && styles.chipActive]}
              onPress={() => selectFilter("all")}
            >
              <Text style={filter === "all" ? styles.chipActiveText : styles.chipText}>
                All · {records.length}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filter === "urgent" }}
              style={[styles.chip, filter === "urgent" && styles.chipActive]}
              onPress={() => selectFilter("urgent")}
            >
              <Text style={filter === "urgent" ? styles.chipActiveText : styles.chipText}>
                High / critical · {urgent.length}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.intro}>
            Showing {visible.length} of {filtered.length} matching visible records.
          </Text>
        </View>
      )}
      {status === "ready" && filtered.length === 0 && (
        <Text style={styles.intro}>No visible incidents match this filter.</Text>
      )}
      {visible.map((record) => (
        <View
          key={record.id}
          style={[styles.reviewCard, isUrgentIncident(record) && styles.urgentCard]}
        >
          <Text style={styles.label}>{record.title}</Text>
          <Text style={styles.intro}>
            Severity: {record.severity} · Status: {record.status}
          </Text>
        </View>
      ))}
      {visible.length < filtered.length && (
        <Pressable
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => setLimit((value) => value + reviewPageSize)}
        >
          <Text style={styles.secondaryText}>Show more incidents</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: status === "loading" }}
        disabled={status === "loading"}
        style={[styles.secondary, status === "loading" && styles.disabled]}
        onPress={refresh}
      >
        <Text style={styles.secondaryText}>Refresh incident evidence</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, gap: 12 },
  eyebrow: { color: colours.brand, fontWeight: "900", letterSpacing: 2 },
  title: { color: colours.ink, fontSize: 24, fontWeight: "800" },
  intro: { color: colours.muted, lineHeight: 20, marginBottom: 8 },
  label: { color: colours.ink, fontWeight: "800", marginTop: 6 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  reviewCard: {
    backgroundColor: colours.card,
    borderColor: colours.line,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    padding: 14,
  },
  urgentCard: { borderColor: colours.danger },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colours.card,
  },
  area: { minHeight: 120, paddingTop: 14, textAlignVertical: "top" },
  severities: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#ccc",
  },
  chipActive: { backgroundColor: "#111", borderColor: "#111" },
  chipText: { textTransform: "capitalize", fontWeight: "700" },
  chipActiveText: { color: "white", textTransform: "capitalize", fontWeight: "800" },
  secondary: {
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#bbb",
    marginTop: 6,
  },
  secondaryText: { fontWeight: "800" },
  primary: {
    minHeight: 54,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
    backgroundColor: colours.brand,
    marginTop: 4,
  },
  primaryText: { color: "white", fontWeight: "900" },
  disabled: { opacity: 0.5 },
});
