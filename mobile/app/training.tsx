import { usePanel } from "@/lib/use-panel";
import { checkCredential, credentialLink, credentialCode } from "@/lib/skillfinch";
import { Redirect, router } from "expo-router";
import { useCallback, useRef, useState, type ComponentProps } from "react";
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
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate } from "@/lib/operational-day";
import { trainingCertificateState } from "@/lib/training-evidence";
import { colours, screen } from "@/lib/theme";
import {
  parseHygieneRegister,
  qualificationLabels,
  validTrainingDate,
} from "@/lib/food-hygiene-register";

type Person = { id: string; full_name: string | null };
type Course = { id: string; title_en: string; required: boolean };
type RecordRow = {
  id: string;
  user_id: string;
  course_id: string | null;
  course_name: string | null;
  provider: string | null;
  certificate_reference: string | null;
  completed_at: string | null;
  certificate_valid_to: string | null;
  verified_at: string | null;
  verified_by: string | null;
};

export default function Training() {
  const { session, role, organizationId, locationId, loading, workspaceReady, serviceStatus } =
    useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady || !organizationId) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  return <TrainingWorkspace key={`${session.user.id}:${organizationId}:${locationId}:${role}`} />;
}

function TrainingWorkspace() {
  const openPanel = usePanel();
  const { session, role, organizationId, locationId, actionPermissions } = useSession();
  const manager =
    (role === "owner" || role === "manager") && actionPermissions.includes("records.signOff");
  const writeLock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [personId, setPersonId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [courseName, setCourseName] = useState("");
  const [provider, setProvider] = useState("");
  const [reference, setReference] = useState("");
  const [completedOn, setCompletedOn] = useState("");
  const [validTo, setValidTo] = useState("");
  const [search, setSearch] = useState("");
  const [recordFilter, setRecordFilter] = useState<"all" | "review">("all");
  const userId = session?.user.id;
  const load = useCallback(
    async (isCurrent: () => boolean) => {
      if (!organizationId || !userId) throw new Error("Workspace required");
      const [qualification, courses, records, members] = await Promise.all([
        supabase.rpc("get_my_food_hygiene_register"),
        readEvidencePages<Course>(
          (from, to) =>
            supabase
              .from("training_courses")
              .select("id,title_en,required", { count: "exact" })
              .order("required", { ascending: false })
              .order("id")
              .range(from, to),
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<RecordRow>(
          (from, to) => {
            const query = supabase
              .from("training_records")
              .select(
                "id,user_id,course_id,course_name,provider,certificate_reference,completed_at,certificate_valid_to,verified_at,verified_by",
                { count: "exact" },
              )
              .eq("organization_id", organizationId);
            return (manager ? query : query.eq("user_id", userId))
              .order("completed_at", { ascending: false })
              .order("id")
              .range(from, to);
          },
          (row) => row.id,
          isCurrent,
        ),
        readEvidencePages<{ id: string; user_id: string }>(
          (from, to) => {
            const query = supabase
              .from("organization_memberships")
              .select("id,user_id", { count: "exact" })
              .eq("organization_id", organizationId)
              .eq("status", "active")
              .in("role", ["owner", "manager", "chef", "staff"]);
            return (manager ? query : query.eq("user_id", userId)).order("id").range(from, to);
          },
          (row) => row.id,
          isCurrent,
        ),
      ]);
      if (qualification.error) throw qualification.error;
      const register = parseHygieneRegister(qualification.data, organizationId);
      if (!isCurrent()) throw new Error("Training request superseded");
      const people: Person[] = [];
      const ids = [...new Set(members.map((member) => member.user_id))];
      for (let offset = 0; offset < ids.length; offset += 100) {
        if (!isCurrent()) throw new Error("Training request superseded");
        const result = await supabase
          .from("profiles")
          .select("id,full_name")
          .in("id", ids.slice(offset, offset + 100));
        if (result.error || !Array.isArray(result.data))
          throw new Error("Staff directory unavailable");
        people.push(...(result.data as Person[]));
      }
      return { register, courses, records, people, ids };
    },
    [organizationId, userId, manager],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const people = data?.people ?? [];
  const courses = data?.courses ?? [];
  const visibleRecords = status === "ready" ? (data?.records ?? []) : [];
  const register = data?.register;
  const canRecord = Boolean(manager && register?.canVerify && locationId && status === "ready");
  const today = operationalDate(new Date(), "Europe/London");
  const horizon = operationalDate(new Date(), "Europe/London", 30);
  const reviewRecords = visibleRecords.filter((record) => {
    const certificateState = trainingCertificateState(record, today, horizon);
    return certificateState !== "Recorded expiry beyond 30 days";
  });
  const selectedRecords = recordFilter === "review" ? reviewRecords : visibleRecords;
  const term = search.trim().toLowerCase();
  const filteredRecords = term
    ? selectedRecords.filter((record) =>
        [
          record.provider,
          record.certificate_reference,
          record.course_name,
          courses.find((item) => item.id === record.course_id)?.title_en,
          manager ? people.find((item) => item.id === record.user_id)?.full_name : null,
        ].some((value) => value?.toLowerCase().includes(term)),
      )
    : selectedRecords;
  const emptyReview = recordFilter === "review" && reviewRecords.length === 0;

  const save = async () => {
    if (!userId || !organizationId || !locationId || !canRecord || !data || writeLock.current) {
      return;
    }
    const selectedPerson = personId || userId;
    if (
      !data.ids.includes(selectedPerson) ||
      (courseId
        ? !courses.some((course) => course.id === courseId)
        : courseName.trim().length < 2) ||
      !provider.trim()
    ) {
      Alert.alert("Add required details", "Choose an active member, course and provider.");
      return;
    }
    if (
      !validTrainingDate(completedOn) ||
      completedOn > today ||
      (validTo && (!validTrainingDate(validTo) || validTo < completedOn))
    ) {
      Alert.alert(
        "Check the dates",
        "Use actual completion and expiry dates in YYYY-MM-DD format.",
      );
      return;
    }
    const skillfinch = provider.trim().toLowerCase() === "skillfinch";
    const code = skillfinch ? credentialCode(reference) : null;
    if (
      skillfinch &&
      (!code ||
        visibleRecords.some(
          (r) =>
            r.provider?.trim().toLowerCase() === "skillfinch" &&
            r.certificate_reference?.trim().toLowerCase() === code,
        ))
    ) {
      Alert.alert(
        "Check SkillFinch reference",
        "Use a valid issuer code that is not already in the register.",
      );
      return;
    }
    writeLock.current = true;
    setSaving(true);
    try {
      if (code && process.env.EXPO_PUBLIC_SKILLFINCH_PUBLISHABLE_KEY) {
        const issuer = await checkCredential(
          code,
          process.env.EXPO_PUBLIC_SKILLFINCH_PUBLISHABLE_KEY,
        );
        if (
          issuer.status !== "active" ||
          issuer.title.toLowerCase() !==
            (courseId ? courses.find((c) => c.id === courseId)?.title_en : courseName)
              ?.trim()
              .toLowerCase() ||
          issuer.expiry !== validTo
        ) {
          Alert.alert(
            "Evidence needs review",
            "Check the current certificate status, course title and expiry with SkillFinch.",
          );
          return;
        }
      }
      const result = await supabase
        .from("training_records")
        .insert({
          user_id: selectedPerson,
          organization_id: organizationId,
          location_id: locationId,
          course_id: courseId || null,
          course_name: courseId ? null : courseName.trim(),
          provider: provider.trim(),
          certificate_reference: code || reference.trim() || null,
          progress: 100,
          completed_at: `${completedOn}T12:00:00.000Z`,
          certificate_valid_to: validTo || null,
        })
        .select("id")
        .single();
      if (result.error || !result.data?.id) throw new Error("Training not confirmed");
      setCourseId("");
      setCourseName("");
      setProvider("");
      setReference("");
      setCompletedOn("");
      setValidTo("");
      Alert.alert("Record saved", "Awaiting review. This is not verified Level 2+ evidence.");
      refresh();
    } catch {
      Alert.alert("Could not confirm training", "Refresh evidence before trying again.");
    } finally {
      writeLock.current = false;
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={status === "loading"} onRefresh={refresh} />}
    >
      <Text style={styles.eyebrow}>PEOPLE & EVIDENCE</Text>
      <Text style={styles.title}>Training & certificates</Text>
      <Text style={styles.intro}>
        Record completed UK food-safety training and keep renewal evidence inspection ready.
      </Text>

      {status === "error" && (
        <Text accessibilityRole="alert" style={styles.intro}>
          Training evidence is unavailable. Pull to refresh before making qualification decisions.
        </Text>
      )}
      {status === "loading" && <Text style={styles.intro}>Loading training evidence…</Text>}
      {register && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Level 2+ food hygiene evidence</Text>
          <Text style={styles.intro}>
            {register.canVerify ? "Company register" : "My qualification"} · {register.day} (UK
            date)
          </Text>
          <Text style={styles.detail}>
            This is the business standard, not a universal legal certificate requirement. Verify
            qualifications and record renewals in More → Training renewals.
          </Text>
          {register.members.map((member) => (
            <View key={member.id} style={styles.card}>
              <Text style={styles.cardTitle}>{member.name}</Text>
              <Text style={styles.detail}>{qualificationLabels[member.status]}</Text>
              {member.qualification && (
                <>
                  <Text style={styles.detail}>
                    Level {member.qualification.level} · {member.qualification.title}
                  </Text>
                  <Text style={styles.meta}>
                    Provider expiry: {member.qualification.provider_expires_on ?? "Not specified"}
                  </Text>
                  <Text style={styles.meta}>
                    Refresher due: {member.qualification.renewal_due_on}
                  </Text>
                </>
              )}
            </View>
          ))}
          {register.members.length === 0 && (
            <Text style={styles.detail}>No visible active members.</Text>
          )}
        </View>
      )}
      {canRecord && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Add training record for review</Text>
          <Text style={styles.hint}>Staff member</Text>
          <View style={styles.chips}>
            {people.map((person) => (
              <Chip
                key={person.id}
                label={person.full_name || "Unnamed staff"}
                active={personId === person.id}
                onPress={() => setPersonId(person.id)}
              />
            ))}
          </View>
          <Chip
            label="SkillFinch certificate"
            active={provider === "SkillFinch"}
            onPress={() => {
              setProvider("SkillFinch");
              setCourseId("");
            }}
          />
          <Text style={styles.hint}>Course</Text>
          <View style={styles.chips}>
            {courses.map((course) => (
              <Chip
                key={course.id}
                label={course.title_en}
                active={courseId === course.id}
                onPress={() => {
                  setCourseId(course.id);
                  setCourseName("");
                }}
              />
            ))}
            <Chip label="External / other" active={!courseId} onPress={() => setCourseId("")} />
          </View>
          {!courseId && (
            <Field
              value={courseName}
              onChangeText={setCourseName}
              placeholder="External course title"
            />
          )}
          <Field value={provider} onChangeText={setProvider} placeholder="Training provider" />
          <Field
            value={reference}
            onChangeText={setReference}
            placeholder="Certificate reference (optional)"
          />
          {provider.trim().toLowerCase() === "skillfinch" && (
            <>
              <Text>
                Check the 32-character code with the issuer. Confirm the learner separately. An
                issue date may differ from completion.
              </Text>
              <Pressable
                accessibilityRole="link"
                style={{ minHeight: 48, justifyContent: "center" }}
                onPress={() => {
                  const url = credentialLink(reference);
                  if (!url) return Alert.alert("Enter a valid SkillFinch code");
                  openPanel(url, "SkillFinch certificate", "issuer");
                }}
              >
                <Text style={styles.link}>Check with SkillFinch</Text>
              </Pressable>
            </>
          )}
          <View style={styles.dateRow}>
            <Field
              value={completedOn}
              onChangeText={setCompletedOn}
              placeholder="Completed YYYY-MM-DD"
              compact
            />
            <Field
              value={validTo}
              onChangeText={setValidTo}
              placeholder="Valid to YYYY-MM-DD"
              compact
            />
          </View>
          <Pressable disabled={saving} style={styles.primary} onPress={() => void save()}>
            <Text style={styles.primaryText}>{saving ? "Saving…" : "Save for review"}</Text>
          </Pressable>
        </View>
      )}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{manager ? "Team records" : "My records"}</Text>
        <Pressable onPress={() => router.push("/documents")}>
          <Text style={styles.link}>Certificate files ›</Text>
        </Pressable>
      </View>
      {status === "ready" && (
        <View style={styles.form}>
          <Text style={styles.formTitle}>Certificate review queue</Text>
          <Text style={styles.intro}>
            {manager ? "Visible records across your organisation." : "Your visible records."}
          </Text>
          <Text style={styles.detail}>
            Review overdue renewals, missing dates and unverified evidence.
          </Text>
          <View style={styles.chips}>
            <Chip
              label={`All records · ${visibleRecords.length}`}
              active={recordFilter === "all"}
              onPress={() => setRecordFilter("all")}
            />
            <Chip
              label={`Needs review · ${reviewRecords.length}`}
              active={recordFilter === "review"}
              onPress={() => setRecordFilter("review")}
            />
          </View>
          <TextInput
            style={styles.input}
            accessibilityLabel="Search visible certificates"
            autoCorrect={false}
            placeholder="Course, provider or reference"
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <Pressable
              accessibilityRole="button"
              style={{ minHeight: 48, justifyContent: "center" }}
              onPress={() => setSearch("")}
            >
              <Text accessibilityLiveRegion="polite" style={styles.link}>
                {filteredRecords.length} of {selectedRecords.length} records · Clear search
              </Text>
            </Pressable>
          )}
          {emptyReview && visibleRecords.length > 0 && (
            <Text style={styles.detail}>
              No visible records match this review filter. Check the full register for completeness.
            </Text>
          )}
        </View>
      )}
      {filteredRecords.map((record) => {
        const course = courses.find((item) => item.id === record.course_id);
        const person = people.find((item) => item.id === record.user_id);
        const recordStatus = trainingCertificateState(record, today, horizon);
        const statusStyle =
          recordStatus === "Recorded expiry passed"
            ? styles.red
            : recordStatus === "Recorded expiry beyond 30 days"
              ? styles.green
              : styles.amber;
        return (
          <View key={record.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>
                  {course?.title_en || record.course_name || "Training record"}
                </Text>
                {manager && (
                  <Text style={styles.meta}>{person?.full_name || "Unnamed staff member"}</Text>
                )}
              </View>
              <Text style={[styles.badge, statusStyle]}>{recordStatus}</Text>
            </View>
            <Text style={styles.detail}>
              {record.provider || "Provider not recorded"}
              {record.certificate_reference ? ` · ${record.certificate_reference}` : ""}
            </Text>
            {record.provider?.trim().toLowerCase() === "skillfinch" &&
              credentialLink(record.certificate_reference ?? "") && (
                <Pressable
                  accessibilityRole="link"
                  style={{ minHeight: 48, justifyContent: "center" }}
                  onPress={() =>
                    openPanel(
                      credentialLink(record.certificate_reference ?? "")!,
                      "SkillFinch certificate",
                      "issuer",
                    )
                  }
                >
                  <Text style={styles.link}>Check current issuer status</Text>
                </Pressable>
              )}
            <Text style={styles.meta}>
              Expiry {record.certificate_valid_to || "not recorded"} · Completed{" "}
              {record.completed_at
                ? new Date(record.completed_at).toLocaleDateString("en-GB", {
                    timeZone: "Europe/London",
                  })
                : "not recorded"}{" "}
              ·{" "}
              {record.verified_at && record.verified_by
                ? "manager verified"
                : "awaiting verification"}
            </Text>
          </View>
        );
      })}
      {status === "ready" && visibleRecords.length === 0 && (
        <Text style={styles.empty}>No training records yet.</Text>
      )}
      <Text style={styles.disclaimer}>
        Haccora records evidence supplied by the business. It does not represent that an external
        course is accredited or replace competent food-safety instruction.
      </Text>
    </ScrollView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Field({
  compact = false,
  ...props
}: ComponentProps<typeof TextInput> & { compact?: boolean }) {
  return (
    <TextInput
      {...props}
      accessibilityLabel={props.accessibilityLabel ?? props.placeholder}
      autoCapitalize="sentences"
      style={[styles.input, compact && styles.compactInput]}
    />
  );
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: colours.canvas },
  page: { ...screen, gap: 12 },
  eyebrow: {
    color: "#c8102e",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.8,
  },
  title: { fontSize: 22, fontWeight: "800" },
  intro: { color: "#666", fontSize: 12, lineHeight: 17 },
  form: {
    backgroundColor: "white",
    borderColor: "#ddd",
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 15,
  },
  formTitle: { fontSize: 16, fontWeight: "800" },
  hint: {
    color: "#666",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderColor: "#ccc",
    borderRadius: 999,
    borderWidth: 1,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: "#111", borderColor: "#111" },
  chipText: { color: colours.muted, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: "white" },
  input: {
    borderColor: "#bbb",
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 45,
    paddingHorizontal: 11,
    fontSize: 16,
  },
  dateRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  compactInput: { flex: 1, minWidth: 140 },
  primary: {
    alignItems: "center",
    backgroundColor: "#c8102e",
    borderRadius: 11,
    minHeight: 47,
    justifyContent: "center",
  },
  primaryText: { color: "white", fontSize: 12, fontWeight: "800" },
  sectionRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: { fontSize: 15, fontWeight: "800" },
  link: { color: "#c8102e", fontSize: 11, fontWeight: "800" },
  card: {
    backgroundColor: "white",
    borderColor: "#ddd",
    borderRadius: 14,
    borderWidth: 1,
    gap: 7,
    padding: 14,
  },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  flex: { flex: 1, minWidth: 140 },
  cardTitle: { fontSize: 14, fontWeight: "800" },
  meta: { color: "#555", fontSize: 13, marginTop: 2 },
  detail: { color: "#444", fontSize: 14 },
  badge: {
    borderRadius: 999,
    fontSize: 12,
    fontWeight: "800",
    overflow: "hidden",
    maxWidth: "100%",
    flexShrink: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  red: { backgroundColor: "#fee4e1", color: "#9d2118" },
  amber: { backgroundColor: "#fff0c2", color: "#745000" },
  green: { backgroundColor: "#dcf5e6", color: "#17633a" },
  empty: { color: "#666", paddingVertical: 30, textAlign: "center" },
  disclaimer: { color: "#777", fontSize: 10, lineHeight: 15, marginTop: 5 },
});
