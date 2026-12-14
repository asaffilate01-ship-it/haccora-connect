import { Link, Redirect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { enqueue, readCleaningQueue } from "@/lib/offline-queue";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDay, operationalDate } from "@/lib/operational-day";
import {
  cleaningEvidenceOverview,
  cleaningReviewFilters,
  cleaningReviewLabel,
  cleaningMethodsForReview,
  type CleaningReviewFilter,
  latestCleaningCompletions,
  validCleaningNote,
  type CleaningCompletion,
  type CleaningResult,
} from "@/lib/cleaning-evidence";

type Task = {
  id: string;
  area: string;
  instruction: string;
  chemical: string | null;
  contact_minutes: number | null;
  frequency: string;
  colour_code: string | null;
};

export default function Cleaning() {
  const { session, organizationId, locationId, loading, role, workspaceReady, serviceStatus } =
    useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady || !organizationId || !locationId) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  return <SiteCleaning key={`${session.user.id}:${organizationId}:${locationId}:${role}`} />;
}

function SiteCleaning() {
  const { session, organizationId, locationId } = useSession();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const userId = session?.user.id;
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<CleaningReviewFilter>("all");
  const [search, setSearch] = useState("");
  const lock = useRef(false);
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      if (!organizationId || !locationId || !userId) throw new Error("Workspace required");
      const period = operationalDay(new Date(), "Europe/London");
      // Read the queue first. If sync already removed an entry, the following server read can see it.
      const queued = await readCleaningQueue(userId, organizationId, locationId, period);
      if (!isCurrent()) throw new Error("Cleaning request superseded");
      const [tasks, completions] = await Promise.all([
        readEvidencePages<Task>(
          (from, to) =>
            supabase
              .from("cleaning_tasks")
              .select("id,area,instruction,chemical,contact_minutes,frequency,colour_code", {
                count: "exact",
              })
              .eq("organization_id", organizationId)
              .or(`location_id.eq.${locationId},location_id.is.null`)
              .eq("active", true)
              .order("area")
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<CleaningCompletion>(
          (from, to) =>
            supabase
              .from("cleaning_completions")
              .select("id,task_id,completed_at,result,notes,idempotency_key", { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("location_id", locationId)
              .gte("completed_at", period.start)
              .lt("completed_at", period.end)
              .order("completed_at", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
      ]);
      latestCleaningCompletions(completions);
      return { tasks, completions, queued, day: period.date };
    },
    [organizationId, locationId, userId],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const tasks = data?.tasks ?? [];
  const latest = useMemo(() => latestCleaningCompletions(data?.completions ?? []), [data]);
  const pending = (id: string) => data?.queued.has(id) ?? false;
  const current = status === "ready" && data.day === operationalDate(new Date(), "Europe/London");
  const overview = cleaningEvidenceOverview(tasks, latest, new Set(data?.queued.keys()));
  const visibleTasks = cleaningMethodsForReview(tasks, overview.statuses, filter, search);
  useEffect(() => {
    if (!data) return;
    const checkDay = () => {
      if (data.day !== operationalDate(new Date(), "Europe/London")) refresh();
    };
    const timer = setInterval(checkDay, 60_000);
    return () => clearInterval(timer);
  }, [data, refresh]);

  const complete = async (task: Task, result: CleaningResult) => {
    if (
      !session ||
      !organizationId ||
      !locationId ||
      !data ||
      status !== "ready" ||
      !tasks.some((row) => row.id === task.id) ||
      lock.current ||
      pending(task.id)
    )
      return;
    if (data.day !== operationalDate(new Date(), "Europe/London")) {
      refresh();
      Alert.alert("Operating day changed", "Refresh today's kitchen evidence before recording.");
      return;
    }
    const note = notes[task.id] ?? "";
    if (!validCleaningNote(result, note)) {
      Alert.alert(
        "Describe the result",
        "Record the problem or recleaning action in at least 10 characters.",
      );
      return;
    }
    lock.current = true;
    setBusy(task.id);
    try {
      await enqueue("cleaning_completions", {
        organization_id: organizationId,
        location_id: locationId,
        task_id: task.id,
        task_area_snapshot: task.area,
        completed_by: session.user.id,
        completed_at: new Date().toISOString(),
        result,
        notes: note.trim() || null,
      });
      setNotes((current) => ({ ...current, [task.id]: "" }));
      Alert.alert(
        "Cleaning evidence queued",
        "Saved securely on this device. Refresh to confirm server sync.",
      );
      refresh();
    } catch {
      Alert.alert("Not saved", "Encrypted app storage was unavailable. Please try again.");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={status === "loading"} onRefresh={refresh} />}
    >
      <Text style={styles.eyebrow}>CLEANING SCHEDULE</Text>
      <Text style={styles.title}>Clean safely</Text>
      <Text style={styles.intro}>
        Follow the business instruction, chemical directions and contact time. Record problems
        rather than marking an incomplete task as done.
      </Text>
      {data && <Text style={styles.intro}>{data.day} (UK date) · Selected kitchen</Text>}
      {status === "error" && (
        <Text accessibilityRole="alert" style={styles.intro}>
          Cleaning evidence could not be loaded. Pull to refresh or open Sync to review stored
          entries.
        </Text>
      )}
      {(status === "error" || (data?.queued.size ?? 0) > 0) && (
        <Link href="/sync" style={styles.syncLink}>
          Review device sync
        </Link>
      )}
      {status === "loading" && <Text style={styles.intro}>Loading cleaning evidence…</Text>}
      {current && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Today’s evidence overview</Text>
          <View style={styles.overview}>
            {[
              ["Satisfactory", overview.counts.satisfactory],
              ["Recleaned", overview.counts.recleaned],
              ["Latest issue", overview.counts.issue_reported],
              ["Needs review", overview.needsReview],
              ["No result today", overview.counts.missing],
              ["Queued", overview.counts.pending],
            ].map(([label, count]) => (
              <View key={label} style={styles.metric}>
                <Text style={styles.meta}>{label}</Text>
                <Text style={styles.metricValue}>{count}</Text>
              </View>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Find cleaning method"
            maxLength={100}
            style={styles.input}
            value={search}
            onChangeText={setSearch}
            placeholder="Search area, method or chemical"
          />
          {search.length > 0 && (
            <Pressable
              accessibilityRole="button"
              style={styles.filter}
              onPress={() => setSearch("")}
            >
              <Text style={styles.filterText}>Clear search</Text>
            </Pressable>
          )}
          <Text style={styles.meta}>Reported issues and unverified records appear first.</Text>
          <View style={styles.actions}>
            {cleaningReviewFilters.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: filter === item.id }}
                style={[styles.filter, filter === item.id && styles.selectedFilter]}
                onPress={() => setFilter(item.id)}
              >
                <Text style={styles.filterText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.meta} accessibilityLiveRegion="polite">
            Showing {visibleTasks.length} of {overview.total} active methods. Latest results are not
            schedule sign-off or closure of corrective actions.
          </Text>
        </View>
      )}
      {status === "ready" && !current && (
        <Text accessibilityRole="alert" style={styles.intro}>
          UK operating day changed. Pull to refresh before reviewing or recording.
        </Text>
      )}
      {current &&
        visibleTasks.map((task) => {
          const last = latest.get(task.id);
          return (
            <View key={task.id} style={styles.card}>
              <View style={styles.top}>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>{task.area}</Text>
                  <Text style={styles.frequency}>{task.frequency.replace("_", " ")}</Text>
                </View>
                <Text style={styles.last}>
                  {last
                    ? new Date(last.completed_at).toLocaleTimeString("en-GB", {
                        timeZone: "Europe/London",
                      })
                    : "No result today"}
                </Text>
              </View>
              <Text style={styles.instruction}>{task.instruction}</Text>
              <Text style={styles.meta}>
                {task.chemical || "Use the approved site method"}
                {task.contact_minutes !== null ? ` · ${task.contact_minutes} min contact time` : ""}
                {task.colour_code ? ` · ${task.colour_code}` : ""}
              </Text>
              <Text style={styles.meta}>
                {cleaningReviewLabel(overview.statuses.get(task.id) ?? "missing")}
              </Text>
              {last?.notes && <Text style={styles.meta}>Last recorded note: {last.notes}</Text>}
              {pending(task.id) && (
                <Text style={styles.meta}>
                  {data.queued.get(task.id) === "conflict"
                    ? "Conflicting record. Review this entry in Sync."
                    : data.queued.get(task.id) === "failed"
                      ? "Upload failed. The entry is stored on this device for retry."
                      : "Stored on this device. Refresh after sync."}
                </Text>
              )}
              <TextInput
                accessibilityLabel="Actual cleaning outcome or corrective action"
                maxLength={2000}
                editable={current && !busy && !pending(task.id)}
                style={styles.input}
                value={notes[task.id] || ""}
                onChangeText={(value) => setNotes((current) => ({ ...current, [task.id]: value }))}
                placeholder="Note or corrective action"
              />
              <View style={styles.actions}>
                <Pressable
                  disabled={!!busy || pending(task.id) || !current}
                  style={styles.done}
                  onPress={() => void complete(task, "satisfactory")}
                >
                  <Text style={styles.doneText}>
                    {busy === task.id ? "Saving…" : "Satisfactory"}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={!!busy || pending(task.id) || !current}
                  style={styles.issue}
                  onPress={() => void complete(task, "recleaned")}
                >
                  <Text style={styles.issueText}>Recleaned</Text>
                </Pressable>
                <Pressable
                  disabled={!!busy || pending(task.id) || !current}
                  style={styles.issue}
                  onPress={() => void complete(task, "issue_reported")}
                >
                  <Text style={styles.issueText}>Report issue</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      {current && tasks.length > 0 && visibleTasks.length === 0 && (
        <Text style={styles.intro}>No methods match your search and review filter.</Text>
      )}
      {current && tasks.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No cleaning schedule yet</Text>
          <Text style={styles.emptyText}>
            An owner or manager can configure site-specific tasks in the Haccora web workspace.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  syncLink: { color: "#8a1023", paddingVertical: 12, fontWeight: "700" },
  page: { gap: 12, padding: 18, paddingBottom: 90 },
  eyebrow: { color: "#c8102e", fontSize: 10, fontWeight: "900", letterSpacing: 1.8 },
  title: { fontSize: 22, fontWeight: "800" },
  intro: { color: "#666", fontSize: 12, lineHeight: 17 },
  card: {
    backgroundColor: "#fff",
    borderColor: "#e1e1e1",
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    padding: 13,
  },
  top: { alignItems: "flex-start", flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: "800" },
  frequency: {
    color: "#c8102e",
    fontSize: 9,
    fontWeight: "900",
    marginTop: 2,
    textTransform: "uppercase",
  },
  last: { color: "#777", fontSize: 9, maxWidth: 105, textAlign: "right" },
  instruction: { color: "#333", fontSize: 12, lineHeight: 18 },
  meta: { color: "#666", fontSize: 10, lineHeight: 15 },
  input: {
    backgroundColor: "#fafafa",
    borderColor: "#ddd",
    borderRadius: 9,
    borderWidth: 1,
    fontSize: 11,
    padding: 10,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  overview: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: {
    flexBasis: "46%",
    flexGrow: 1,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "#e1e1e1",
    padding: 10,
  },
  metricValue: { fontSize: 22, fontWeight: "800" },
  filter: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 9,
    paddingHorizontal: 10,
  },
  selectedFilter: { borderColor: "#b42318", backgroundColor: "#fef2f2" },
  filterText: { fontSize: 12, fontWeight: "700", color: "#333" },
  done: {
    alignItems: "center",
    backgroundColor: "#176b3a",
    borderRadius: 9,
    flex: 1,
    minHeight: 48,
    padding: 10,
  },
  doneText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  issue: {
    alignItems: "center",
    borderColor: "#b42318",
    borderRadius: 9,
    borderWidth: 1,
    flex: 1,
    minHeight: 48,
    padding: 10,
  },
  issueText: { color: "#b42318", fontSize: 11, fontWeight: "900" },
  empty: {
    alignItems: "center",
    borderColor: "#ccc",
    borderRadius: 14,
    borderStyle: "dashed",
    borderWidth: 1,
    padding: 24,
  },
  emptyTitle: { fontSize: 13, fontWeight: "800" },
  emptyText: { color: "#777", fontSize: 11, lineHeight: 16, marginTop: 4, textAlign: "center" },
});
