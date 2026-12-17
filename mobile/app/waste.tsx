import { WasteStockPosting } from "@/components/WasteStockPosting";
import * as Crypto from "expo-crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { readEvidencePages } from "@/lib/evidence-pages";
import { operationalDate, operationalDay } from "@/lib/operational-day";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import { colours, screen } from "@/lib/theme";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import {
  WASTE_REASONS,
  confirmsWasteWrite,
  parseWasteForm,
  recordedGbp,
  summarizeWaste,
  verifyWastePeriod,
  type WasteForm,
  type WasteRow,
  type WasteScope,
} from "@/lib/waste-evidence";

const fields =
  "id,organization_id,location_id,user_id,item,qty,unit,reason,note,cost_gbp,cost_eur,source_currency,logged_at";
const roles = ["owner", "manager", "chef", "staff"];
const emptyForm: WasteForm = { item: "", qty: "", unit: "kg", reason: "", note: "", cost: "" };
type Write = NonNullable<ReturnType<typeof parseWasteForm>> & {
  id: string;
  organization_id: string;
  location_id: string;
  user_id: string;
};

const money = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });

export default function Waste() {
  const { session, workspaceReady, organizationId, locationId, locationName, role, serviceStatus } =
    useSession();
  if (
    !session ||
    !workspaceReady ||
    !organizationId ||
    !locationId ||
    !role ||
    !roles.includes(role) ||
    serviceStatus !== "active"
  ) {
    return (
      <View style={styles.page}>
        <Text style={styles.title}>Waste records</Text>
        <Text style={styles.detail}>An active, authorised kitchen workspace is required.</Text>
      </View>
    );
  }
  return (
    <WasteWorkspace
      key={JSON.stringify([session.user.id, organizationId, locationId, role])}
      organizationId={organizationId}
      locationId={locationId}
      locationName={locationName}
      userId={session.user.id}
      canPostStock={["owner", "manager", "chef"].includes(role)}
    />
  );
}

function WasteWorkspace({
  organizationId,
  locationId,
  locationName,
  userId,
  canPostStock,
}: WasteScope & { locationName: string | null; userId: string; canPostStock: boolean }) {
  const { width } = useWindowDimensions();
  const [reviewId, setReviewId] = useState("");
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(emptyForm);
  const [pending, setPending] = useState<Write | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const scope = { organizationId, locationId };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    async (current: () => boolean) => {
      const now = new Date();
      const day = operationalDate(now, "Europe/London");
      const from = operationalDate(now, "Europe/London", -6);
      const period = {
        start: operationalDay(new Date(from + "T12:00:00Z"), "Europe/London").start,
        end: operationalDay(now, "Europe/London").end,
      };
      const data = await readEvidencePages<WasteRow>(
        (first, last) =>
          supabase
            .from("waste_entries")
            .select(fields, { count: "exact" })
            .eq("organization_id", organizationId)
            .eq("location_id", locationId)
            .gte("logged_at", period.start)
            .lt("logged_at", period.end)
            .order("logged_at", { ascending: false })
            .order("id", { ascending: false })
            .range(first, last),
        (row) => row.id,
        current,
      );
      const rows = verifyWastePeriod(data, { organizationId, locationId }, period);
      return { rows, summary: summarizeWaste(rows), from, day };
    },
    [organizationId, locationId],
  );
  const evidence = useFocusedEvidence(load);
  const parsed = parseWasteForm(form);
  const locked = busy || pending !== null;

  const save = async () => {
    if (lock.current || (!pending && !parsed)) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    setConfirmed(false);
    try {
      // A cached workspace permits viewing the screen, not authorising a live write.
      const auth = await supabase.auth.getUser();
      const context = await supabase.rpc("get_my_context");
      const workspace = context.data as Record<string, unknown> | null;
      if (
        !mounted.current ||
        auth.error ||
        auth.data.user?.id !== userId ||
        context.error ||
        !workspace ||
        workspace.organization_id !== organizationId ||
        workspace.location_id !== locationId ||
        workspace.membership_status !== "active" ||
        workspace.service_status !== "active" ||
        !roles.includes(String(workspace.role))
      ) {
        throw new Error("Workspace unavailable");
      }
      const current = await supabase.auth.getSession();
      if (current.error || current.data.session?.user.id !== userId || !mounted.current) {
        throw new Error("Account changed");
      }
      const values: Write = pending ?? {
        ...parsed!,
        id: Crypto.randomUUID(),
        organization_id: organizationId,
        location_id: locationId,
        user_id: userId,
      };
      setPending(values);
      const result = await supabase
        .from("waste_entries")
        .insert(values)
        .select(fields)
        .maybeSingle();
      let saved = result.data;
      if (result.error || !saved) {
        const prior = await supabase
          .from("waste_entries")
          .select(fields)
          .eq("id", values.id)
          .eq("organization_id", organizationId)
          .eq("location_id", locationId)
          .eq("user_id", userId)
          .maybeSingle();
        if (prior.error) throw prior.error;
        saved = prior.data;
      }
      if (!confirmsWasteWrite(saved, values, scope)) throw new Error("Waste save unconfirmed");
      if (mounted.current) {
        setPending(null);
        setForm(emptyForm);
        setConfirmed(true);
        setMessage("Waste evidence saved. Stock balances have not changed.");
        evidence.refresh();
      }
    } catch {
      if (mounted.current) {
        setMessage("Save not confirmed. Reconnect and retry here before starting another entry.");
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>SUSTAINABILITY · SELECTED KITCHEN</Text>
      <Text style={styles.title}>Record waste</Text>
      <Text style={styles.detail}>{locationName ?? "Selected kitchen"} · Online evidence</Text>
      <View style={styles.card}>
        <Text style={styles.heading}>What was wasted?</Text>
        <View style={[styles.form, width >= 700 && styles.wide]}>
          {(
            [
              ["item", "Item", false, 160],
              ["qty", "Quantity", true, 14],
              ["unit", "Unit", false, 20],
              ["cost", "Recorded total cost (£, optional)", true, 14],
            ] as const
          ).map(([field, label, decimal, maxLength]) => (
            <View key={field} style={[styles.field, width >= 700 && styles.wideField]}>
              <Text style={styles.label}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                style={styles.input}
                value={form[field]}
                maxLength={maxLength}
                keyboardType={decimal ? "decimal-pad" : "default"}
                editable={!locked}
                onChangeText={(value) => setForm((prior) => ({ ...prior, [field]: value }))}
              />
            </View>
          ))}
        </View>
        <Text style={styles.label}>Reason</Text>
        <View style={styles.chips}>
          {WASTE_REASONS.map((reason) => (
            <Pressable
              key={reason}
              accessibilityRole="button"
              accessibilityState={{ selected: form.reason === reason, disabled: locked }}
              disabled={locked}
              style={[styles.button, form.reason === reason && styles.selected]}
              onPress={() => setForm((prior) => ({ ...prior, reason }))}
            >
              <Text style={styles.buttonText}>{reason}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Evidence note (required for Other)</Text>
        <TextInput
          accessibilityLabel="Evidence note"
          style={[styles.input, styles.note]}
          value={form.note}
          multiline
          maxLength={1000}
          editable={!locked}
          onChangeText={(note) => setForm((prior) => ({ ...prior, note }))}
        />
        <Text style={styles.detail}>
          Enter a positive quantity and unit. Leave cost blank when unknown.
        </Text>
        {pending && (
          <Text style={styles.error}>
            Keep this screen open while retrying. The pending entry is not stored offline.
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy || (!pending && !parsed)}
          style={[styles.primary, (busy || (!pending && !parsed)) && styles.disabled]}
          onPress={() => void save()}
        >
          <Text style={styles.primaryText}>
            {busy ? "Saving…" : pending ? "Retry same entry" : "Save waste evidence"}
          </Text>
        </Pressable>
        {!!message && (
          <Text accessibilityLiveRegion="polite" style={confirmed ? styles.detail : styles.error}>
            {message}
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Last 7 UK calendar days</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={evidence.refresh}
          disabled={busy}
        >
          <Text style={styles.buttonText}>Refresh records</Text>
        </Pressable>
        {evidence.status === "loading" ? (
          <ActivityIndicator accessibilityLabel="Loading waste evidence" color={colours.brand} />
        ) : evidence.status === "error" ? (
          <Text style={styles.error}>Waste evidence unavailable. No period totals are shown.</Text>
        ) : (
          <>
            <Text style={styles.detail}>
              {evidence.data.from} to {evidence.data.day}
            </Text>
            <View style={[styles.form, width >= 700 && styles.wide]}>
              <View style={[styles.field, width >= 700 && styles.wideField]}>
                <Text style={styles.label}>Recorded GBP loss</Text>
                <Text style={styles.number}>{money(evidence.data.summary.recordedGbp)}</Text>
              </View>
              <View style={[styles.field, width >= 700 && styles.wideField]}>
                <Text style={styles.label}>Visible entries / uncosted in GBP</Text>
                <Text style={styles.number}>
                  {evidence.data.summary.entries} / {evidence.data.summary.unpriced}
                </Text>
              </View>
            </View>
            {evidence.data.summary.units.map(([unit, amount]) => (
              <Text key={unit} style={styles.detail}>
                {amount.toLocaleString("en-GB", { maximumFractionDigits: 6 })} {unit}
              </Text>
            ))}
            <Text style={styles.label}>Recent records</Text>
            {evidence.data.rows.length === 0 && (
              <Text style={styles.detail}>No visible records in this period.</Text>
            )}
            {evidence.data.rows.slice(page * 10, (page + 1) * 10).map((row) => {
              const cost = recordedGbp(row);
              return (
                <View key={row.id} style={styles.record}>
                  <Text style={styles.label}>{row.item}</Text>
                  <Text style={styles.detail}>
                    {row.qty} {row.unit} · {row.reason}
                  </Text>
                  <Text style={styles.detail}>
                    {cost === null ? "Uncosted in GBP" : money(cost)}
                  </Text>
                  {canPostStock &&
                    (reviewId === row.id ? (
                      <WasteStockPosting
                        key={row.id}
                        row={row}
                        userId={userId}
                        onClose={() => setReviewId("")}
                      />
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.button}
                        onPress={() => setReviewId(row.id)}
                      >
                        <Text style={styles.buttonText}>Review stock deduction</Text>
                      </Pressable>
                    ))}
                </View>
              );
            })}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                disabled={page === 0}
                onPress={() => {
                  setReviewId("");
                  setPage(Math.max(0, page - 1));
                }}
              >
                <Text style={styles.buttonText}>Previous</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                disabled={(page + 1) * 10 >= evidence.data.rows.length}
                onPress={() => {
                  setReviewId("");
                  setPage(page + 1);
                }}
              >
                <Text style={styles.buttonText}>Next</Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
      <Text style={styles.detail}>
        Recorded observations and staff-entered costs only. Recording waste does not deduct
        inventory. Authorised managers may separately review and post online. Use the web register
        for longer periods and analysis.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { ...screen, maxWidth: 960, gap: 12 },
  eyebrow: { color: colours.brand, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: colours.ink, fontSize: 23, fontWeight: "900" },
  heading: { color: colours.ink, fontSize: 17, fontWeight: "800" },
  label: { color: colours.ink, fontSize: 13, fontWeight: "700" },
  detail: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  error: { color: colours.danger, fontSize: 13, fontWeight: "700", lineHeight: 19 },
  number: { color: colours.ink, fontSize: 22, fontWeight: "900" },
  card: {
    gap: 12,
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 14,
    backgroundColor: colours.card,
    padding: 14,
  },
  form: { gap: 12 },
  wide: { flexDirection: "row", flexWrap: "wrap" },
  field: { minWidth: 0, gap: 5 },
  wideField: { flexGrow: 1, flexBasis: "45%", minWidth: 140 },
  input: {
    minHeight: 48,
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colours.ink,
    backgroundColor: colours.card,
  },
  note: { minHeight: 80, textAlignVertical: "top", paddingVertical: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderColor: colours.line,
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: colours.card,
  },
  selected: { backgroundColor: colours.brandSoft, borderColor: colours.brand },
  buttonText: { color: colours.ink, fontSize: 13, fontWeight: "700" },
  primary: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colours.brand,
  },
  primaryText: { color: "#fff", fontWeight: "800" },
  disabled: { opacity: 0.45 },
  record: { borderTopWidth: 1, borderColor: colours.line, paddingTop: 8, gap: 3 },
});
