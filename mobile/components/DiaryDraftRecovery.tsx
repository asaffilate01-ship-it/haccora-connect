import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { colours } from "@/lib/theme";
import {
  canRecoverDiary,
  diaryFieldLabels,
  diaryFieldText,
  diaryRecoveryMessage,
  type DiaryEditor,
  type DiaryField,
} from "@/lib/diary-integrity";

export default function DiaryDraftRecovery({
  editor,
  onResolve,
}: {
  editor: DiaryEditor;
  onResolve: (fields: DiaryField[]) => void;
}) {
  const [selected, setSelected] = useState<DiaryField[]>([]);
  const recovery = editor.recovery;
  if (!recovery) return null;
  const sameDay = editor.ready && editor.day === recovery.day;
  const canUse = canRecoverDiary(editor);
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.label}>
        Your edits for {recovery.day}
      </Text>
      <Text style={styles.text}>{diaryRecoveryMessage(editor)}</Text>
      {recovery.fields.map((field) => (
        <View key={field} style={styles.field}>
          <Text style={styles.label}>{diaryFieldLabels[field]}</Text>
          {sameDay && (
            <Text selectable style={styles.text}>
              Saved · {diaryFieldText(editor.draft[field])}
            </Text>
          )}
          <Text selectable style={styles.text}>
            Your edit · {diaryFieldText(recovery.values[field])}
          </Text>
          {canUse && (
            <View style={styles.row}>
              <Text style={styles.text}>Use my edit</Text>
              <Switch
                accessibilityLabel={`Use my edit to ${diaryFieldLabels[field].toLowerCase()}`}
                value={selected.includes(field)}
                onValueChange={(on) =>
                  setSelected(on ? [...selected, field] : selected.filter((item) => item !== field))
                }
              />
            </View>
          )}
        </View>
      ))}
      {canUse && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !selected.length }}
          disabled={!selected.length}
          onPress={() => onResolve(selected)}
          style={[styles.primary, !selected.length && styles.disabled]}
        >
          <Text style={styles.primaryText}>Use selected edits</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" onPress={() => onResolve([])} style={styles.secondary}>
        <Text style={styles.label}>{sameDay ? "Keep saved version" : "Dismiss these edits"}</Text>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderColor: colours.line,
    borderWidth: 1,
    backgroundColor: colours.card,
    padding: 16,
    gap: 12,
  },
  field: { borderTopWidth: 1, borderColor: colours.line, paddingTop: 10, gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  label: { color: colours.ink, fontWeight: "700", fontSize: 14 },
  text: { color: colours.ink, lineHeight: 20 },
  primary: {
    backgroundColor: colours.ink,
    borderRadius: 12,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: colours.card, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  secondary: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
    borderColor: colours.line,
  },
});
