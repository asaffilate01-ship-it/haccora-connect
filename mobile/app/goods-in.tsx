import { Redirect } from "expo-router";
import { useRef, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { enqueue } from "@/lib/offline-queue";
import { useSession } from "@/lib/session";
import { operationalDate } from "@/lib/operational-day";
import { validateDelivery } from "@/lib/goods-in-evidence";

export default function GoodsIn() {
  const {
    session,
    workspaceReady,
    organizationId,
    locationId,
    actionPermissions,
    loading,
    role,
    serviceStatus,
  } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady || !organizationId || !locationId) return <Redirect href="/onboarding" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (role === "inspector" || !actionPermissions.includes("purchasing.receive"))
    return <Redirect href="/more" />;
  return (
    <GoodsInWorkspace
      key={`${session.user.id}:${organizationId}:${locationId}:${role}`}
      userId={session.user.id}
      organizationId={organizationId}
      locationId={locationId}
    />
  );
}

function GoodsInWorkspace({
  userId,
  organizationId,
  locationId,
}: {
  userId: string;
  organizationId: string;
  locationId: string;
}) {
  const [supplier, setSupplier] = useState("");
  const [product, setProduct] = useState("");
  const [reference, setReference] = useState("");
  const [lot, setLot] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [temperature, setTemperature] = useState("");
  const [useBy, setUseBy] = useState("");
  const [packagingOk, setPackagingOk] = useState(false);
  const [conditionOk, setConditionOk] = useState(false);
  const [allergenLabelOk, setAllergenLabelOk] = useState(false);
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [busy, setBusy] = useState(false);

  const writeLock = useRef(false);
  const input = {
    supplier,
    product,
    quantity,
    unit,
    delivery_temp_c: temperature,
    use_by: useBy,
    delivery_reference: reference,
    packaging_ok: packagingOk,
    condition_ok: conditionOk,
    allergen_label_ok: allergenLabelOk,
    corrective_action: correctiveAction,
  };
  const save = async (status: "accepted" | "rejected") => {
    if (writeLock.current) return;
    const today = operationalDate(new Date(), "Europe/London");
    const validation = validateDelivery(input, status, today);
    if (!validation.ok) {
      return Alert.alert(
        status === "rejected"
          ? "Corrective action required or check details"
          : "Check delivery details",
        validation.error,
      );
    }
    writeLock.current = true;
    setBusy(true);
    try {
      await enqueue("goods_in_logs", {
        organization_id: organizationId,
        location_id: locationId,
        user_id: userId,
        supplier: supplier.trim(),
        product: product.trim(),
        delivery_reference: reference.trim() || null,
        batch_lot: lot.trim() || null,
        quantity: validation.quantity,
        unit: unit.trim() || null,
        delivery_temp_c: validation.temperature,
        temp_ok: validation.tempOk,
        packaging_ok: packagingOk,
        condition_ok: conditionOk,
        allergen_label_ok: allergenLabelOk,
        use_by: useBy || null,
        status,
        corrective_action: validation.correctiveAction,
        received_at: new Date().toISOString(),
      });
      setSupplier("");
      setProduct("");
      setReference("");
      setLot("");
      setQuantity("");
      setTemperature("");
      setUseBy("");
      setCorrectiveAction("");
      setPackagingOk(false);
      setConditionOk(false);
      setAllergenLabelOk(false);
      Alert.alert(
        "Delivery queued",
        "Evidence is stored locally for sync. Server acceptance and stock adjustment are not confirmed.",
      );
    } catch {
      Alert.alert("Not saved", "Encrypted app storage was unavailable. Please try again.");
    } finally {
      writeLock.current = false;
      setBusy(false);
    }
  };

  const today = operationalDate(new Date(), "Europe/London");
  const accepted = validateDelivery(input, "accepted", today);
  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>TRACEABILITY</Text>
      <Text style={styles.title}>Delivery check</Text>
      <Text style={styles.intro}>
        Check food at receipt and keep supplier, batch, date and corrective-action evidence.
      </Text>
      <View style={styles.grid}>
        <Field value={supplier} setValue={setSupplier} placeholder="Supplier" half />
        <Field value={product} setValue={setProduct} placeholder="Product" half />
        <Field
          value={reference}
          setValue={setReference}
          placeholder="Delivery note reference"
          half
        />
        <Field value={lot} setValue={setLot} placeholder="Batch / lot" half />
        <Field value={quantity} setValue={setQuantity} placeholder="Quantity" numeric half />
        <Field value={unit} setValue={setUnit} placeholder="Unit" half />
        <Field
          value={temperature}
          setValue={setTemperature}
          placeholder="Delivery temperature °C"
          numeric
          half
        />
        <Field value={useBy} setValue={setUseBy} placeholder="Use-by YYYY-MM-DD" half />
      </View>
      <View style={styles.checks}>
        <Check label="Packaging intact" value={packagingOk} setValue={setPackagingOk} />
        <Check label="Condition acceptable" value={conditionOk} setValue={setConditionOk} />
        <Check
          label="Allergen information present"
          value={allergenLabelOk}
          setValue={setAllergenLabelOk}
        />
      </View>
      {!accepted.ok && <Text style={styles.warning}>{accepted.error}</Text>}
      <TextInput
        style={[styles.input, styles.area]}
        multiline
        value={correctiveAction}
        onChangeText={setCorrectiveAction}
        placeholder="Corrective action for rejected items"
      />
      <View style={styles.actions}>
        <Pressable
          disabled={busy || !accepted.ok}
          style={[styles.accept, !accepted.ok && styles.disabled]}
          onPress={() => void save("accepted")}
        >
          <Text style={styles.actionText}>Accept delivery</Text>
        </Pressable>
        <Pressable disabled={busy} style={styles.reject} onPress={() => void save("rejected")}>
          <Text style={styles.rejectText}>Reject / return</Text>
        </Pressable>
      </View>
      <Text style={styles.disclaimer}>
        Confirm each check against approved product-specific acceptance limits. The existing
        temperature guard is 8 °C, not a universal limit. Leave the reading blank only when the
        approved method does not require measurement.
      </Text>
    </ScrollView>
  );
}

function Field({
  value,
  setValue,
  placeholder,
  numeric,
  half,
}: {
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
  numeric?: boolean;
  half?: boolean;
}) {
  return (
    <TextInput
      style={[styles.input, half && styles.half]}
      value={value}
      onChangeText={setValue}
      placeholder={placeholder}
      keyboardType={numeric ? "decimal-pad" : "default"}
    />
  );
}
function Check({
  label,
  value,
  setValue,
}: {
  label: string;
  value: boolean;
  setValue: (value: boolean) => void;
}) {
  return (
    <View style={styles.checkRow}>
      <Text style={styles.checkLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={setValue}
        trackColor={{ false: "#efb2ac", true: "#93d3ad" }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  page: { gap: 12, padding: 18, paddingBottom: 90 },
  eyebrow: { color: "#c8102e", fontSize: 10, fontWeight: "900", letterSpacing: 1.8 },
  title: { fontSize: 22, fontWeight: "800" },
  intro: { color: "#666", fontSize: 12, lineHeight: 17 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 12,
    padding: 11,
    width: "100%",
  },
  half: { width: "48.5%" },
  area: { minHeight: 78, textAlignVertical: "top" },
  checks: {
    backgroundColor: "#fff",
    borderColor: "#ddd",
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
  },
  checkRow: {
    alignItems: "center",
    borderBottomColor: "#eee",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 48,
  },
  checkLabel: { fontSize: 12, fontWeight: "700" },
  warning: {
    backgroundColor: "#fff0c7",
    borderRadius: 10,
    color: "#7a5000",
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 16,
    padding: 11,
  },
  actions: { flexDirection: "row", gap: 8 },
  accept: {
    alignItems: "center",
    backgroundColor: "#176b3a",
    borderRadius: 10,
    flex: 1,
    padding: 12,
  },
  reject: {
    alignItems: "center",
    borderColor: "#b42318",
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    padding: 12,
  },
  actionText: { color: "#fff", fontSize: 11, fontWeight: "900" },
  rejectText: { color: "#b42318", fontSize: 11, fontWeight: "900" },
  disabled: { opacity: 0.35 },
  disclaimer: { color: "#777", fontSize: 10, lineHeight: 15 },
});
