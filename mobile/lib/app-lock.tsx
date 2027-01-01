import { useSession } from "@/lib/session";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { BrandLogo } from "@/components/BrandLogo";

const KEY = "haccora-biometric-lock-v1";
type LockContextValue = { enabled: boolean; setEnabled: (value: boolean) => Promise<boolean> };
const LockContext = createContext<LockContextValue>({
  enabled: false,
  setEnabled: async () => false,
});

export function AppLockProvider({ children }: PropsWithChildren) {
  const { session } = useSession();
  const actor = session?.user.id;
  const [admitted, admit] = useState<string | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [attempt, requestUnlock] = useState(0);
  useEffect(() => {
    let current = true;
    let authenticating = false;
    let protectedDevice = true;
    let background = AppState.currentState === "background";
    setChecked(null);
    setLocked(true);
    if (!actor) {
      admit(null);
      setEnabledState(false);
      return;
    }
    const check = async () => {
      if (!current || authenticating || background) return;
      authenticating = true;
      try {
        const enabledHere = (await AsyncStorage.getItem(KEY)) === "true";
        if (!current) return;
        protectedDevice = enabledHere;
        setEnabledState(enabledHere);
        const unlocked =
          !enabledHere ||
          (!background &&
            (
              await LocalAuthentication.authenticateAsync({
                promptMessage: "Unlock Haccora",
                cancelLabel: "Cancel",
                disableDeviceFallback: false,
              })
            ).success);
        if (current) {
          if (unlocked && !background) admit(actor);
          setLocked(!unlocked || background);
          setChecked(actor);
        }
      } catch {
        if (current) {
          setLocked(true);
          setChecked(actor);
        }
      } finally {
        authenticating = false;
      }
    };
    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        background = true;
        if (protectedDevice) setLocked(true);
      }
      if (state === "active" && background) {
        background = false;
        void check();
      }
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, [actor, attempt]);
  const setEnabled = async (value: boolean) => {
    if (value) {
      const [hardware, enrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      if (!hardware || !enrolled) return false;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Enable Haccora app lock",
      });
      if (!result.success) return false;
    }
    await AsyncStorage.setItem(KEY, String(value));
    setEnabledState(value);
    requestUnlock((a) => a + 1);
    setLocked(false);
    return true;
  };
  return (
    <LockContext.Provider value={{ enabled, setEnabled }}>
      {!actor || admitted === actor ? (
        <View
          style={{ flex: 1 }}
          pointerEvents={actor && locked ? "none" : "auto"}
          accessibilityElementsHidden={!!actor && locked}
          importantForAccessibility={actor && locked ? "no-hide-descendants" : "auto"}
        >
          {children}
        </View>
      ) : null}
      {actor && (checked !== actor || locked) && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <BrandLogo light maxWidth={148} />
          <Text style={styles.title}>App locked</Text>
          <Text style={styles.body}>
            Authenticate with your device to protect food-safety records.
          </Text>
          <Pressable
            style={styles.button}
            disabled={checked !== actor}
            onPress={() => requestUnlock((a) => a + 1)}
          >
            <Text style={styles.buttonText}>Unlock</Text>
          </Pressable>
        </View>
      )}
    </LockContext.Provider>
  );
}

export const useAppLock = () => useContext(LockContext);
const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: "#111",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  title: { marginTop: 18, color: "white", fontSize: 24, fontWeight: "800" },
  body: { marginTop: 8, color: "#bbb", textAlign: "center", lineHeight: 21 },
  button: {
    marginTop: 24,
    minHeight: 52,
    minWidth: 180,
    borderRadius: 15,
    backgroundColor: "#e43f2c",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "white", fontWeight: "800" },
});
