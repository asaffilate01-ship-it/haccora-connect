import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Alert,
  BackHandler,
  Pressable,
  Text,
  View,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from "react-native";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { panelPolicy } from "@/lib/panel-policy";
import { PanelContext, type OpenPanel } from "@/lib/use-panel";
import { colours } from "@/lib/theme";

type Page = ReturnType<typeof panelPolicy> & { title: string; scope: string };
export function PanelProvider({ children }: { children: ReactNode }) {
  const w = useSession();
  const scope = JSON.stringify([
    w.session?.user.id,
    w.platformRole,
    w.organizationId,
    w.locationId,
    w.role,
    w.serviceStatus,
  ]);
  const [page, set] = useState<Page | null>(null);
  useEffect(() => {
    set((p) => (p?.scope === scope ? p : null));
  }, [scope]);
  const open: OpenPanel = (input, title, kind = "workspace") => {
    try {
      set({ ...panelPolicy(input, kind, process.env.EXPO_PUBLIC_WEB_APP_URL), title, scope });
    } catch {
      Alert.alert("Unavailable", "Check the destination or ask your administrator for help.");
    }
  };
  const visible = page?.scope === scope;
  return (
    <PanelContext.Provider value={open}>
      <View
        style={{ flex: 1 }}
        pointerEvents={visible ? "none" : "auto"}
        accessibilityElementsHidden={visible}
        importantForAccessibility={visible ? "no-hide-descendants" : "auto"}
      >
        {children}
      </View>
      {visible && <Panel page={page} close={() => set(null)} />}
    </PanelContext.Provider>
  );
}
function Panel({ page, close }: { page: Page; close: () => void }) {
  const safe = useSafeAreaInsets();
  const ref = useRef<WebView<object>>(null);
  const [back, canBack] = useState(false);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [host, show] = useState(new URL(page.uri).hostname);
  const goBack = () => (back && !failed ? ref.current?.goBack() : close());
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  });
  const blocked = () =>
    Alert.alert("Navigation blocked", "This destination is outside the current task.");
  return (
    <View
      accessibilityViewIsModal
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: "white",
          paddingTop: safe.top,
          paddingBottom: safe.bottom,
          paddingLeft: safe.left,
          paddingRight: safe.right,
        },
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 10,
          borderBottomColor: colours.line,
          borderBottomWidth: 1,
        }}
      >
        {back && !failed && (
          <Pressable accessibilityRole="button" onPress={goBack} style={s.button}>
            <Text style={s.action}>Back</Text>
          </Pressable>
        )}
        <View style={{ flex: 1, paddingVertical: 8 }}>
          <Text accessibilityRole="header" style={{ fontWeight: "800", color: colours.ink }}>
            {page.title}
          </Text>
          <Text numberOfLines={1} style={{ color: colours.muted, fontSize: 12 }}>
            {host}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={close} style={s.button}>
          <Text style={s.action}>Done</Text>
        </Pressable>
      </View>
      {failed ? (
        <View style={{ padding: 24, gap: 12 }}>
          <Text accessibilityRole="alert">
            Could not display this page. Check your connection. Confirm any recent changes before
            trying again.
          </Text>
          <Pressable
            accessibilityRole="button"
            style={s.button}
            onPress={() => {
              canBack(false);
              show(new URL(page.uri).hostname);
              retry((v) => v + 1);
              fail(false);
            }}
          >
            <Text style={s.action}>Try again</Text>
          </Pressable>
        </View>
      ) : Platform.OS === "web" ? (
        <iframe
          title={page.title}
          src={page.uri}
          referrerPolicy="no-referrer"
          sandbox={page.kind === "evidence" ? "" : "allow-scripts allow-forms allow-same-origin"}
          style={{ border: 0, flex: 1, width: "100%" }}
        />
      ) : (
        <WebView<object>
          key={attempt}
          ref={ref}
          source={{ uri: page.uri }}
          incognito
          cacheEnabled={false}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          allowFileAccess={false}
          mixedContentMode="never"
          javaScriptEnabled={page.kind !== "evidence"}
          javaScriptCanOpenWindowsAutomatically={false}
          setSupportMultipleWindows
          onOpenWindow={blocked}
          // A non-matching library whitelist opens the OS browser. Intercept every scheme here.
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={(req) => {
            if (page.allows(req.url)) return true;
            blocked();
            return false;
          }}
          onNavigationStateChange={(state) => {
            if (!page.allows(state.url)) {
              ref.current?.stopLoading();
              fail(true);
              return;
            }
            canBack(state.canGoBack);
            show(new URL(state.url).hostname);
          }}
          startInLoadingState
          renderLoading={() => (
            <ActivityIndicator
              style={StyleSheet.absoluteFill}
              accessibilityLabel="Loading"
              color={colours.brand}
            />
          )}
          onError={() => fail(true)}
          onHttpError={(e) => {
            if (e.nativeEvent.url === page.uri) fail(true);
          }}
          onContentProcessDidTerminate={() => fail(true)}
          onRenderProcessGone={() => fail(true)}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  button: { minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: "center" },
  action: { color: colours.brand, fontWeight: "800" },
});
