import { useState } from "react";
import { router } from "expo-router";
import { ScrollView, View, Text, Pressable, StyleSheet } from "react-native";
import { colours, screen, cardShadow } from "@/lib/theme";
import {
  roles,
  actions,
  steps,
  perform,
  handover,
  initialShift,
  type Role,
} from "@/lib/shift-practice";

export default function Practice() {
  const [role, pick] = useState<Role>("Staff");
  const [showSummary, setSummary] = useState(false);
  const [shift, set] = useState(initialShift);
  const done = steps(shift),
    index = done.indexOf(false),
    next = actions[index];
  const allowed = next?.roles.some((r) => r === role);
  return (
    <ScrollView contentContainerStyle={[screen, { gap: 18 }]}>
      <View style={s.hero}>
        <View style={[s.line, { flexWrap: "wrap", justifyContent: "space-between" }]}>
          <Text style={s.over}>HACCORA · PRACTICE</Text>
          <Pressable
            accessibilityRole="link"
            style={{ minHeight: 48, justifyContent: "center" }}
            onPress={() => router.replace("/login")}
          >
            <Text style={[s.light, { fontWeight: "800" }]}>Sign in →</Text>
          </Pressable>
        </View>
        <Text style={s.title}>Morning shift</Text>
        <Text style={s.light}>Fictional records · No account needed</Text>
        <View style={s.line}>
          {done.map((ok, i) => (
            <View
              key={i}
              style={{
                backgroundColor: ok ? "#89e3b8" : "#525659",
                height: 7,
                flex: 1,
                borderRadius: 5,
              }}
            />
          ))}
        </View>
        <Text accessibilityLiveRegion="polite" style={s.light}>
          {done.filter(Boolean).length} of {done.length} tasks complete
        </Text>
      </View>
      <Text style={s.heading}>Work as</Text>
      <View style={[s.line, { flexWrap: "wrap" }]}>
        {roles.map((r) => (
          <Pressable
            key={r}
            accessibilityRole="button"
            accessibilityState={{ selected: role === r }}
            style={[s.chip, role === r && { backgroundColor: colours.ink }]}
            onPress={() => pick(r)}
          >
            <Text style={{ fontWeight: "700", color: role === r ? "white" : colours.ink }}>
              {r}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={s.panel}>
        <Text style={[s.over, { color: colours.brand }]}>
          {index < 0 ? "COMPLETE" : "UP NEXT   /   0" + (index + 1)}
        </Text>
        <Text style={s.heading}>{next?.label ?? "Handover complete"}</Text>
        <Text style={s.copy}>
          {next?.hint ?? "The sample stays on this screen. No changes have been sent."}
        </Text>
        {next &&
          (allowed ? (
            <Pressable
              accessibilityRole="button"
              style={s.button}
              onPress={() => set((v) => perform(v, role, index))}
            >
              <Text style={s.cta}>{next.label} →</Text>
            </Pressable>
          ) : (
            <Text style={s.copy}>Switch to {next.roles.join(" or ")} to continue.</Text>
          ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showSummary }}
        style={s.chip}
        onPress={() => setSummary(!showSummary)}
      >
        <Text style={s.heading}>{showSummary ? "Hide handover" : "Review shift handover"}</Text>
      </Pressable>
      {showSummary && (
        <View style={s.panel}>
          <Text style={[s.over, { color: colours.brand }]}>SAMPLE · REVIEW BEFORE USE</Text>
          <Text style={s.copy}>{handover(shift)}</Text>
        </View>
      )}
      <Text style={s.heading}>Shift record</Text>
      {actions.map((a, i) => (
        <View key={a.key} style={s.line}>
          <Text style={{ fontSize: 17, color: done[i] ? colours.success : colours.muted }}>
            {done[i] ? "✓" : "○"}
          </Text>
          <Text style={[s.copy, { flex: 1 }]}>{a.label}</Text>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        style={s.chip}
        onPress={() => {
          setSummary(false);
          set(initialShift);
          pick("Staff");
        }}
      >
        <Text>Reset practice</Text>
      </Pressable>
      <Pressable accessibilityRole="link" style={s.chip} onPress={() => router.replace("/login")}>
        <Text>Sign in to a real workspace →</Text>
      </Pressable>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: "#10292d", padding: 22, borderRadius: 24, gap: 13 },
  over: { color: "#a9ead7", fontSize: 12, letterSpacing: 1, fontWeight: "800" },
  title: { color: "white", fontSize: 30, fontWeight: "800" },
  light: { fontSize: 16, color: "white" },
  line: { flexDirection: "row", gap: 8, alignItems: "center" },
  heading: { fontSize: 21, fontWeight: "800", color: colours.ink },
  panel: { backgroundColor: "white", borderRadius: 22, padding: 20, gap: 15, ...cardShadow },
  chip: {
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 14,
    backgroundColor: "white",
    paddingHorizontal: 14,
    flexGrow: 1,
  },
  copy: { fontSize: 16, lineHeight: 23, color: "#364046" },
  button: {
    backgroundColor: colours.brand,
    minHeight: 55,
    padding: 12,
    justifyContent: "center",
    borderRadius: 14,
  },
  cta: { color: "white", fontWeight: "800", fontSize: 16, textAlign: "center" },
});
