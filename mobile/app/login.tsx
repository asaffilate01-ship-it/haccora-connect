import { Redirect, router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { BrandLogo } from "@/components/BrandLogo";
import { colours } from "@/lib/theme";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { getNativeDemoRoleOptions } from "@/lib/native-demo-role-options";
import { matchesNativeTrainingIdentity, nativeTrainingVault } from "@/lib/training-access";

export default function Login() {
  const { session } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState(false);
  const [demoRole, setDemoRole] = useState("");
  const [showRoles, setShowRoles] = useState(false);
  const [business, setBusiness] = useState("");
  const [showBusinesses, setShowBusinesses] = useState(false);
  const training = process.env.EXPO_PUBLIC_DEMO_TRAINING_ENABLED === "true";
  const roles = getNativeDemoRoleOptions().filter((identity) => !training || identity.training);
  const selectedRole = roles.find((role) => role.id === demoRole);
  const canReuse = training && selectedRole?.training === true && nativeTrainingVault.available();
  const canSubmit =
    !!email.trim() &&
    (!!password || canReuse) &&
    (!training || (selectedRole?.training === true && email === selectedRole.email));
  const businesses = [...new Set(roles.map((role) => role.group))];
  const visibleRoles = training ? roles.filter((role) => role.group === business) : roles;
  if (session) return <Redirect href="/" />;
  const submit = async () => {
    if (submitting.current || !canSubmit) return;
    const credential = password || (canReuse ? nativeTrainingVault.take() : null);
    if (!credential) {
      setError(true);
      return;
    }
    if (!training) nativeTrainingVault.clear();
    submitting.current = true;
    setBusy(true);
    setError(false);
    try {
      const { data, error: failure } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: credential,
      });
      if (failure) throw failure;
      if (training) {
        const verified =
          selectedRole && data.user && matchesNativeTrainingIdentity(selectedRole, data.user);
        if (!verified || !data.user) {
          await supabase.auth.signOut({ scope: "local" });
          throw new Error("Unexpected training identity");
        }
        nativeTrainingVault.remember(credential, data.user.id);
      }
      setPassword("");
      router.replace("/");
    } catch {
      nativeTrainingVault.clear();
      setError(true);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return (
    <ScrollView
      style={styles.canvas}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable
        accessibilityRole="link"
        onPress={() => router.replace("/")}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text style={{ color: colours.brand, fontWeight: "700" }}>← Haccora home</Text>
      </Pressable>
      <BrandLogo maxWidth={154} style={styles.brand} />
      {!training && (
        <Text
          style={{
            fontWeight: "800",
            fontSize: 12,
            color: colours.brand,
            letterSpacing: 1.4,
            marginBottom: 8,
          }}
        >
          KITCHEN WORKSPACE
        </Text>
      )}
      <Text style={styles.title}>{training ? "Haccora training workspace" : "Welcome back"}</Text>
      {!training && (
        <Text
          style={{
            color: colours.muted,
            fontSize: 16,
            lineHeight: 23,
            marginBottom: 20,
          }}
        >
          Sign in to see today’s checks, alerts and handover for your site.
        </Text>
      )}
      {training && !roles.length && (
        <Text accessibilityRole="alert">The isolated demo connection is not configured.</Text>
      )}
      {roles.length > 0 && (
        <View style={styles.demoPanel}>
          <Text style={styles.demoTitle}>Choose a demo role</Text>
          {training && (
            <>
              <Text style={styles.demoText}>
                Fictional records only. Never enter customer credentials.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select training business"
                accessibilityState={{
                  expanded: showBusinesses,
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => {
                  setShowBusinesses((current) => !current);
                  setShowRoles(false);
                }}
                style={styles.roleChoice}
              >
                <Text style={styles.demoTitle}>{business || "Select business"}</Text>
              </Pressable>
              {showBusinesses &&
                businesses.map((group) => (
                  <Pressable
                    key={group}
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: business === group,
                      disabled: busy,
                    }}
                    disabled={busy}
                    onPress={() => {
                      setBusiness(group);
                      setDemoRole("");
                      setEmail("");
                      setPassword("");
                      setError(false);
                      setShowBusinesses(false);
                      setShowRoles(true);
                    }}
                    style={[styles.roleChoice, business === group && styles.selectedRole]}
                  >
                    <Text style={styles.demoTitle}>{group}</Text>
                  </Pressable>
                ))}
            </>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              expanded: showRoles,
              disabled: busy || !visibleRoles.length,
            }}
            disabled={busy || !visibleRoles.length}
            onPress={() => setShowRoles((current) => !current)}
            style={styles.roleChoice}
          >
            <Text style={styles.demoTitle}>{selectedRole?.label ?? "Select dashboard"}</Text>
          </Pressable>
          {showRoles &&
            visibleRoles.map((role) => (
              <Pressable
                key={role.id}
                accessibilityRole="radio"
                accessibilityState={{
                  checked: role.id === demoRole,
                  disabled: busy,
                }}
                disabled={busy}
                onPress={() => {
                  setDemoRole(role.id);
                  setEmail(role.email);
                  setPassword("");
                  setError(false);
                  setShowRoles(false);
                }}
                style={[styles.roleChoice, role.id === demoRole && styles.selectedRole]}
              >
                <Text style={styles.demoTitle}>{role.label}</Text>
                <Text style={styles.demoText}>{role.description}</Text>
              </Pressable>
            ))}
          <Text style={styles.demoText}>
            {training
              ? "Select a role. You can reuse your private code after an explicit demo switch."
              : "Use the private password for the selected identity. SaaS operator roles are available in the isolated web demo."}
          </Text>
        </View>
      )}
      {!training && (
        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          accessibilityLabel="Email"
          placeholder="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (selectedRole && value !== selectedRole.email) {
              setDemoRole("");
              setPassword("");
            }
          }}
          style={styles.input}
        />
      )}
      {canReuse && <Text style={styles.demoText}>Private code available for this switch.</Text>}
      <TextInput
        autoCapitalize="none"
        autoComplete="current-password"
        secureTextEntry
        accessibilityLabel={selectedRole?.training ? "Demo access code" : "Password"}
        placeholder={selectedRole?.training ? "Demo access code" : "Password"}
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />
      {error && (
        <Text accessibilityRole="alert">
          Sign in failed. Check your details and connection, then try again.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !canSubmit}
        accessibilityState={{ disabled: busy || !canSubmit, busy }}
        onPress={submit}
        style={styles.button}
      >
        <Text style={styles.buttonText}>{busy ? "Signing in…" : "Sign in"}</Text>
      </Pressable>
      {!training && !selectedRole?.training && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={styles.recovery}
          onPress={() => router.push("/forgot-password")}
        >
          <Text style={styles.recoveryText}>Forgot your password?</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  canvas: { flex: 1, backgroundColor: "#fff" },
  page: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 24,
    gap: 14,
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
  },
  demoPanel: {
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  demoTitle: { color: colours.ink, fontSize: 14, fontWeight: "700" },
  demoText: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  roleChoice: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    minHeight: 48,
    padding: 10,
    justifyContent: "center",
    gap: 3,
  },
  selectedRole: {
    borderColor: colours.brand,
    backgroundColor: colours.brandSoft,
  },
  brand: { alignSelf: "flex-start", marginBottom: 4 },
  title: { color: "#111", fontSize: 24, fontWeight: "800", marginBottom: 16 },
  input: {
    borderWidth: 1,
    borderColor: "#d8d8d8",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  button: {
    backgroundColor: "#bd2b1b",
    minHeight: 48,
    borderRadius: 24,
    padding: 15,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  recovery: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  recoveryText: {
    color: "#a31024",
    fontSize: 16,
    textDecorationLine: "underline",
  },
});
