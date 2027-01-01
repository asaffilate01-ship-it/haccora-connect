import { usePanel } from "@/lib/use-panel";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useState, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from "react-native";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import { readEvidencePages } from "@/lib/evidence-pages";
import { colours, screen } from "@/lib/theme";
import { operationalDate } from "@/lib/operational-day";
import { calibrationResult } from "@/lib/calibration-evidence";
import { toggleSign } from "@/lib/evidence-input";
import { registers, availableRegisters, partnerSummary, type Register } from "@/lib/operations";
import { clockState, attendanceKey } from "@/lib/attendance";
import { randomUUID } from "expo-crypto";

type Scope = { org: string; site: string; user: string; role: string; tab: Register };
type Card = { id: string; title: string; detail: string; note: string };
type Result = { cards: Card[]; clock?: ReturnType<typeof clockState> };
function Button({
  label,
  press,
  active = false,
  disabled = false,
}: {
  label: string;
  press: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => [
        s.btn,
        active && s.active,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={{ color: active ? "white" : colours.ink, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}
export default function Operations() {
  const w = useSession();
  const params = useLocalSearchParams<{ view?: string }>();
  if (w.loading) return null;
  if (!w.session) return <Redirect href="/login" />;
  if (w.platformRole) return <Redirect href="/platform-access" />;
  if (!w.workspaceReady) return <Redirect href="/onboarding" />;
  if (w.serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (w.role === "inspector") return <Redirect href="/inspection-readiness" />;
  if (!w.role || !w.organizationId || !w.locationId) return <Redirect href="/workspaces" />;
  const allowed = availableRegisters(w.role);
  const tab = allowed.find((k) => k === params.view);
  if (!tab) return <Redirect href="/more" />;
  return (
    <RegisterView
      key={[w.session.user.id, w.organizationId, w.locationId, w.role, tab].join(":")}
      tab={tab}
      role={w.role}
      user={w.session.user.id}
      org={w.organizationId}
      site={w.locationId}
    />
  );
}
async function loadRegister(
  { org, site, user, tab }: Scope,
  current: () => boolean,
): Promise<Result> {
  const today = operationalDate(new Date(), "Europe/London");
  if (tab === "partners") {
    const status = await supabase.functions.invoke("omniqora-platform", {
      body: { action: "status" },
    });
    let summary = "Status unavailable";
    try {
      if (status.error || !current()) throw Error();
      const history =
        status.data?.connected === true
          ? await supabase.functions.invoke("omniqora-platform", { body: { action: "ai_recent" } })
          : null;
      if (history?.error) throw Error();
      summary = partnerSummary(status.data, history?.data, org, user);
    } catch {
      summary = "Connection or review count unavailable";
    }
    const receipts = await supabase
      .from("dishbee_runtime_events")
      .select("id,event_type,status,received_at,target_id")
      .eq("organization_id", org)
      .eq("haccora_location_id", site)
      .order("received_at", { ascending: false })
      .limit(20);
    const cards: Card[] = [
      {
        id: "omni",
        title: "Omniqora",
        detail: summary,
        note: "Review requests stay under human control.",
      },
      {
        id: "skillfinch",
        title: "SkillFinch",
        detail: process.env.EXPO_PUBLIC_SKILLFINCH_PUBLISHABLE_KEY?.startsWith("sb_publishable_")
          ? "Issuer check configured"
          : "Manual issuer verification",
        note: "Confirm the learner and course before signing off.",
      },
      {
        id: "dulcis",
        title: "Dulcis",
        detail: "Signed tests only",
        note: "Review the matching supplier receipt in Integration settings. Live batch imports are unavailable.",
      },
      {
        id: "dish",
        title: "Dishbee · last 20 receipts",
        detail: receipts.error
          ? "Receipt history unavailable"
          : receipts.data?.length
            ? "Compare with the sender’s event history."
            : "No receipts visible at this site",
        note: "Receipt history does not establish current connectivity.",
      },
    ];
    if (!receipts.error)
      for (const r of receipts.data ?? [])
        cards.push({
          id: r.id,
          title: r.event_type,
          detail:
            r.status === "processed" && r.target_id
              ? "Recorded"
              : r.status === "failed"
                ? "Failed · review required"
                : "Unconfirmed · reconcile before retry",
          note: r.received_at,
        });
    return { cards };
  }
  if (tab === "attendance") {
    const base = () =>
      supabase
        .from("time_clock")
        .select("id,clock_in,clock_out")
        .eq("organization_id", org)
        .eq("location_id", site)
        .eq("user_id", user);
    const [open, prior, shifts] = await Promise.all([
      base().is("clock_out", null).limit(2),
      base()
        .not("clock_out", "is", null)
        .order("clock_out", { ascending: false })
        .order("id")
        .limit(1),
      supabase
        .from("shifts")
        .select("id,shift_date,start_time,end_time,role_label")
        .eq("organization_id", org)
        .eq("location_id", site)
        .eq("staff_id", user)
        .gte("shift_date", today)
        .lte("shift_date", operationalDate(new Date(), "Europe/London", 6))
        .order("shift_date")
        .order("start_time"),
    ]);
    if (open.error || prior.error || shifts.error) throw Error();
    return {
      clock: clockState(open.data, prior.data),
      cards: shifts.data.map((r) => ({
        id: r.id,
        title: r.shift_date,
        detail: r.start_time.slice(0, 5) + " – " + r.end_time.slice(0, 5),
        note: r.role_label || "Assigned shift",
      })),
    };
  }
  const config = {
    recalls: [
      "recalls",
      "id,product,batch,reason,severity,status,initiated_at,location_id",
      "initiated_at",
    ],
    lots: [
      "traceability_batches",
      "id,product_name,supplier_name,batch_code,delivery_reference,status,use_by,received_at",
      "received_at",
    ],
    calibration: [
      "calibration_logs",
      "id,device,serial_no,passed,next_due,performed_at,measured_c,reference_c",
      "performed_at",
    ],
  }[tab];
  const rows = await readEvidencePages<Record<string, string | boolean | null>>(
    (from, to) => {
      const query = supabase
        .from(config[0])
        .select(config[1], { count: "exact" })
        .eq("organization_id", org);
      const scoped =
        tab === "recalls"
          ? query.or("location_id.eq." + site + ",location_id.is.null")
          : query.eq("location_id", site);
      return scoped
        .order(config[2], { ascending: false })
        .order("id")
        .range(from, to)
        .returns<Record<string, string | boolean | null>[]>();
    },
    (r) => (typeof r.id === "string" ? r.id : ""),
    current,
  );
  return {
    cards: rows.map((r) => {
      const id = String(r.id);
      if (tab === "recalls")
        return {
          id,
          title: String(r.product),
          detail: [r.status, r.severity, r.batch || "Batch unspecified"].join(" · "),
          note: [r.location_id ? "Site" : "Business-wide", r.reason].join(" · "),
        };
      if (tab === "lots")
        return {
          id,
          title: String(r.product_name),
          detail: [r.batch_code, r.status, r.supplier_name].join(" · "),
          note:
            "Use by " +
            (r.use_by || "unknown") +
            " · " +
            (r.delivery_reference || "No delivery reference"),
        };
      return {
        id,
        title: [r.device, r.serial_no].filter(Boolean).join(" · "),
        detail: [
          r.passed === true ? "Passed" : "Review required",
          String(r.performed_at).slice(0, 10),
        ].join(" · "),
        note:
          "Reference " +
          (r.reference_c ?? "—") +
          " °C · Measured " +
          (r.measured_c ?? "—") +
          " °C · Next due " +
          (r.next_due || "unknown"),
      };
    }),
  };
}
function RegisterView(scope: Scope) {
  const openPanel = usePanel();
  const { tab, org, user, site, role } = scope;
  const w = useSession();
  const { width, fontScale } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [unit, setUnit] = useState("");
  const [reference, setReference] = useState("");
  const [measured, setMeasured] = useState("");
  const [notes, setNotes] = useState("");
  const key = useRef("");
  const [show, setShow] = useState(false);
  const load = useCallback(
    (current: () => boolean) => loadRegister({ org, user, site, role, tab }, current),
    [org, user, site, role, tab],
  );
  const { data, status, refresh } = useFocusedEvidence(load);
  const result = calibrationResult(reference.replace(",", "."), measured.replace(",", "."));
  const cards = (data?.cards ?? []).filter((c) =>
    [c.title, c.detail, c.note].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  async function save() {
    if (lock.current || !data || status !== "ready") return;
    lock.current = true;
    setBusy(true);
    try {
      const actor = await supabase.auth.getSession();
      if (actor.error || actor.data.session?.user.id !== user) throw Error();
      const base = { organization_id: org, location_id: site, user_id: user };
      if (tab === "calibration") {
        if (!result || !unit.trim() || (!result.passed && notes.trim().length < 10)) return;
        key.current ||= randomUUID();
        const saved = await supabase
          .from("calibration_logs")
          .insert({
            ...base,
            device: unit.trim(),
            method: "reference",
            reference_c: result.reference,
            measured_c: result.measured,
            deviation_c: result.deviation,
            passed: result.passed,
            notes: notes.trim() || null,
            idempotency_key: key.current,
          })
          .select("id")
          .single();
        if (saved.error || !saved.data?.id) throw Error();
        key.current = "";
        setReference("");
        setMeasured("");
        setUnit("");
        setNotes("");
        setShow(false);
      } else if (tab === "attendance" && data.clock) {
        const open = data.clock.open;
        const saved = open
          ? await supabase
              .from("time_clock")
              .update({ clock_out: new Date().toISOString() })
              .match({ ...base, id: open.id })
              .is("clock_out", null)
              .select("id,clock_out")
              .single()
          : await supabase
              .from("time_clock")
              .insert({
                ...base,
                role_label: role,
                idempotency_key: attendanceKey(user, site, data.clock.previous),
              })
              .select("id,clock_out")
              .single();
        if (
          saved.error ||
          !saved.data?.id ||
          (open && (saved.data.id !== open.id || !saved.data.clock_out))
        )
          throw Error();
      } else return;
      Alert.alert("Record confirmed");
      refresh();
    } catch {
      Alert.alert("Save unconfirmed", "Check the refreshed register before trying again.");
      refresh();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colours.canvas }}
      contentContainerStyle={s.page}
    >
      <Text style={s.heading}>{registers[tab].title}</Text>
      <Text>{[w.organizationName, w.locationName].filter(Boolean).join(" · ")}</Text>
      <View style={s.row}>
        {availableRegisters(role).map((k) => (
          <Button
            label={registers[k].title}
            key={k}
            active={k === tab}
            disabled={busy}
            press={() => router.setParams({ view: k })}
          />
        ))}
      </View>
      <Button
        label={status === "loading" ? "Checking records…" : "Refresh records"}
        press={refresh}
        disabled={busy || status === "loading"}
      />
      {status === "error" && (
        <Text role="alert">
          Could not verify this register. Refresh or ask your manager to check access.
        </Text>
      )}
      {data && (
        <>
          {data.clock && (
            <View style={s.panel}>
              <Text style={s.title}>
                {data.clock.open
                  ? "Clocked in · " +
                    new Date(data.clock.open.clock_in).toLocaleString("en-GB", {
                      timeZone: "Europe/London",
                    })
                  : "No open clock entry at this site"}
              </Text>
              <Button
                active
                disabled={busy}
                label={data.clock.open ? "Clock out" : "Clock in"}
                press={() => void save()}
              />
              <Text>
                Next seven days · Only shifts linked to your account appear here. Check unassigned
                shifts with your manager.
              </Text>
            </View>
          )}
          {tab === "partners" && (
            <View style={s.row}>
              <Button label="SkillFinch certificates" press={() => router.push("/training")} />
              <Button
                label="Integration settings"
                press={() => openPanel("/app/integrations", "Connected systems")}
              />
              <Button label="Supplier evidence" press={() => router.push("/suppliers")} />
              <Button label="AI review" press={() => openPanel("/app/ai-assistant", "AI review")} />
            </View>
          )}
          {tab === "calibration" && (
            <View style={s.panel}>
              <Button
                label={show ? "Hide draft" : "Record reference check"}
                active
                press={() => setShow(!show)}
                disabled={busy}
              />
              {show && (
                <>
                  <TextInput
                    value={unit}
                    onChangeText={setUnit}
                    editable={!busy}
                    placeholder="Instrument and serial number"
                    accessibilityLabel="Instrument and serial number"
                    style={s.input}
                    maxLength={120}
                  />
                  {(
                    [
                      ["Reference °C", reference, setReference],
                      ["Measured °C", measured, setMeasured],
                    ] as const
                  ).map(([label, value, set]) => (
                    <View key={label} style={s.row}>
                      <TextInput
                        accessibilityLabel={label}
                        placeholder={label}
                        value={value}
                        onChangeText={set}
                        keyboardType="decimal-pad"
                        editable={!busy}
                        maxLength={12}
                        style={[s.input, { flex: 1 }]}
                      />
                      <Button
                        label={"± " + label}
                        disabled={busy}
                        press={() => set(toggleSign(value))}
                      />
                    </View>
                  ))}
                  <Text accessibilityLiveRegion="polite">
                    {result
                      ? "Deviation " +
                        result.deviation +
                        " °C · " +
                        (result.passed
                          ? "Within ±1 °C"
                          : "Record corrective action (10 characters minimum)")
                      : "Enter both reference and measured readings."}
                  </Text>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    editable={!busy}
                    maxLength={1000}
                    multiline
                    accessibilityLabel="Notes or corrective action"
                    placeholder="Notes or corrective action"
                    style={s.input}
                  />
                  <Button
                    label="Save calibration"
                    active
                    disabled={
                      busy ||
                      !unit.trim() ||
                      !result ||
                      (!result.passed && notes.trim().length < 10)
                    }
                    press={() => void save()}
                  />
                </>
              )}
            </View>
          )}
          {tab !== "partners" && (
            <TextInput
              style={s.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search visible records"
              accessibilityLabel="Search visible records"
            />
          )}
          <Text accessibilityLiveRegion="polite">
            {cards.length} visible results
            {!cards.length ? " · Check the full register before making decisions." : ""}
          </Text>
          <View style={s.row}>
            {cards.map((c) => (
              <View
                key={c.id}
                style={[s.panel, { width: width / fontScale >= 680 ? "49%" : "100%" }]}
              >
                <Text style={s.title}>{c.title}</Text>
                <Text>{c.detail}</Text>
                <Text style={{ color: colours.muted }}>{c.note}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { ...screen, maxWidth: 1024, gap: 12 },
  heading: { fontWeight: "900", fontSize: 24 },
  title: { fontWeight: "800", fontSize: 17 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  panel: { padding: 16, gap: 10, backgroundColor: "white", borderRadius: 16 },
  input: {
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    minHeight: 50,
    backgroundColor: "white",
  },
  btn: {
    backgroundColor: "white",
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 14,
    borderColor: colours.line,
    borderWidth: 1,
  },
  active: { backgroundColor: colours.ink },
});
