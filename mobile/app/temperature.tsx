import { decimalInput, readingState, toggleSign } from "@/lib/evidence-input";
import { useRef, useState } from "react";
import { Redirect } from "expo-router";
import { colours, screen } from "@/lib/theme";
import {
  ScrollView,
  useWindowDimensions,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { enqueue } from "@/lib/offline-queue";
import { useSession } from "@/lib/session";

export default function Temperature() {
  const { session, workspaceReady, organizationId, locationId, role, loading, serviceStatus } =
    useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  if (!workspaceReady) return <Redirect href="/onboarding" />;
  if (role === "inspector") return <Redirect href="/inspection-readiness" />;
  if (serviceStatus !== "active") return <Redirect href="/account-status" />;
  if (!organizationId || !locationId || !role) return <Redirect href="/workspaces" />;
  return <ReadingForm key={JSON.stringify([session.user.id, organizationId, locationId, role])} />;
}

function ReadingForm() {
  const { width, fontScale } = useWindowDimensions();
  const [location, setLocation] = useState("");
  const [reading, setReading] = useState("");
  const [targetMin, setTargetMin] = useState("0");
  const [targetMax, setTargetMax] = useState("7");
  const [busy, setBusy] = useState(false);
  const {
    session,
    workspaceReady,
    organizationId,
    locationId,
    role,
    serviceStatus,
    locationName,
    organizationName,
  } = useSession();
  const pending = useRef(false);
  const save = async () => {
    if (pending.current || role === "inspector") return;
    const value = decimalInput(reading);
    const min = decimalInput(targetMin);
    const max = decimalInput(targetMax);
    if (
      !session ||
      !workspaceReady ||
      !locationId ||
      !role ||
      serviceStatus !== "active" ||
      !organizationId ||
      !location.trim() ||
      value === null ||
      min === null ||
      max === null ||
      value < -100 ||
      value > 300 ||
      min < -100 ||
      max > 300 ||
      min >= max
    )
      return Alert.alert(
        "Check the values",
        "Location, reading and valid minimum/maximum limits are required.",
      );
    pending.current = true;
    setBusy(true);
    try {
      await enqueue("temperature_logs", {
        user_id: session.user.id,
        organization_id: organizationId,
        location_id: locationId,
        location: location.trim(),
        reading: value,
        target_min: min,
        target_max: max,
        logged_at: new Date().toISOString(),
      });
      setReading("");
      Alert.alert(
        "Queued on this device",
        "Server sync is not yet confirmed. Do not enter the same reading again.",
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
  const state = readingState(reading, targetMin, targetMax);
  const wide = width / fontScale >= 650;
  const field = (label: string, value: string, update: (value: string) => void, hint: string) => (
    <View style={styles.limit}>
      <Text style={styles.label}>{label.toUpperCase()} °C</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <TextInput
          editable={!busy}
          accessibilityLabel={label + " in degrees Celsius"}
          value={value}
          onChangeText={update}
          keyboardType="decimal-pad"
          placeholder={hint}
          style={[styles.input, { flex: 1, minWidth: 0 }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Change sign of " + label.toLowerCase()}
          disabled={busy}
          onPress={() => update(toggleSign(value))}
          style={styles.sign}
        >
          <Text style={{ fontSize: 20, color: colours.brand }}>±</Text>
        </Pressable>
      </View>
    </View>
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={{ backgroundColor: colours.canvas }}
      contentContainerStyle={styles.page}
    >
      <Text style={{ fontWeight: "900", fontSize: 23 }}>Temperature log</Text>
      <Text>{[organizationName, locationName].filter(Boolean).join(" · ")}</Text>
      <View style={styles.panel}>
        <Text style={styles.label}>UNIT / LOCATION</Text>
        <TextInput
          editable={!busy}
          accessibilityLabel="Unit or location"
          value={location}
          onChangeText={setLocation}
          maxLength={160}
          placeholder="Walk-in fridge"
          style={styles.input}
        />
        <Text>Check both limits against your site plan. Use ± for negative temperatures.</Text>
        <View style={{ flexDirection: wide ? "row" : "column", gap: 10 }}>
          {field("Minimum", targetMin, setTargetMin, "Minimum")}
          {field("Maximum", targetMax, setTargetMax, "Maximum")}
        </View>
      </View>
      <View style={styles.panel}>
        {field("Reading", reading, setReading, "Enter reading")}
        <Text
          accessibilityLiveRegion="polite"
          style={{
            padding: 14,
            borderRadius: 10,
            fontWeight: "700",
            backgroundColor: state === "outside" ? colours.dangerSoft : colours.canvas,
            color: state === "outside" ? colours.danger : colours.ink,
          }}
        >
          {state === "limits"
            ? "Check the limits. Minimum must be below maximum."
            : state === "reading"
              ? "Enter a reading between −100 and 300 °C."
              : state === "outside"
                ? "Outside the entered limits. Record the result and follow your site’s corrective procedure."
                : "Within the entered limits."}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={save}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{busy ? "Saving…" : "Save reading"}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: { ...screen, gap: 14 },
  panel: { padding: 16, borderRadius: 18, backgroundColor: colours.card, gap: 10 },
  sign: {
    width: 50,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colours.brandSoft,
    borderRadius: 12,
  },
  label: { marginTop: 10, fontSize: 11, color: "#666", fontWeight: "800", letterSpacing: 1.5 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
  },
  button: {
    marginTop: 18,
    backgroundColor: colours.brand,
    minHeight: 48,
    borderRadius: 24,
    padding: 15,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "800" },
  limit: { flexGrow: 1, flexShrink: 1, gap: 6 },
});
