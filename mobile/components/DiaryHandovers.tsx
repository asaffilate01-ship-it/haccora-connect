import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colours } from "@/lib/theme";
import { useFocusedEvidence } from "@/lib/use-focused-evidence";
import {
  diaryDateLabel,
  handoverFilters,
  loadDiaryHandovers,
  matchesHandoverFilter,
  type HandoverFilter,
} from "@/lib/diary-handover";

type Props = { organizationId: string; locationId: string; revision: number };

export default function DiaryHandovers(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.control}
      >
        <Text style={styles.heading}>Recent diary handovers</Text>
        <Text style={styles.help}>{open ? "Hide" : "View"}</Text>
      </Pressable>
      {open && <HandoverList key={props.revision} {...props} />}
    </View>
  );
}

function HandoverList({ organizationId, locationId }: Props) {
  const load = useCallback(
    () => loadDiaryHandovers(organizationId, locationId),
    [organizationId, locationId],
  );
  const history = useFocusedEvidence(load);
  const [filter, setFilter] = useState<HandoverFilter>("All entries");
  const [selected, setSelected] = useState<string | null>(null);
  const visible =
    history.data?.entries.filter((entry) => matchesHandoverFilter(entry, filter)) ?? [];
  return (
    <View style={styles.list}>
      <Text style={styles.help}>
        {history.data
          ? `${diaryDateLabel(history.data.from)} – ${diaryDateLabel(history.data.to)}`
          : "Last 30 UK calendar days"}
      </Text>
      <Pressable
        accessibilityRole="button"
        disabled={history.status === "loading"}
        style={styles.action}
        onPress={history.refresh}
      >
        <Text style={styles.label}>Refresh handovers</Text>
      </Pressable>
      {history.status === "error" ? (
        <Text accessibilityRole="alert" style={styles.help}>
          Handovers unavailable. Refresh to try again.
        </Text>
      ) : history.status === "loading" ? (
        <Text accessibilityLiveRegion="polite" style={styles.help}>
          Loading handovers…
        </Text>
      ) : history.data.entries.length === 0 ? (
        <Text style={styles.help}>No saved entries visible for this period.</Text>
      ) : (
        <>
          <View style={styles.filters}>
            {handoverFilters.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{ selected: filter === option }}
                style={[styles.action, filter === option && styles.active]}
                onPress={() => setFilter(option)}
              >
                <Text style={[styles.label, filter === option && styles.activeLabel]}>
                  {option} (
                  {
                    history.data.entries.filter((entry) => matchesHandoverFilter(entry, option))
                      .length
                  }
                  )
                </Text>
              </Pressable>
            ))}
          </View>
          {visible.length === 0 && <Text style={styles.help}>No entries match this filter.</Text>}
          {visible.map((entry) => (
            <View key={entry.id} style={styles.entry}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: selected === entry.id }}
                style={styles.entryButton}
                onPress={() => setSelected(selected === entry.id ? null : entry.id)}
              >
                <Text style={styles.label}>{diaryDateLabel(entry.day)}</Text>
                <Text style={styles.help}>
                  {entry.signature}
                  {entry.reportedProblem ? " · Problem recorded" : ""}
                </Text>
              </Pressable>
              {selected === entry.id && (
                <View style={styles.notes}>
                  <Text style={styles.help}>
                    Opening checks · {entry.opening ? "Completed" : "No completion recorded"}
                  </Text>
                  <Text style={styles.help}>
                    Closing checks · {entry.closing ? "Completed" : "No completion recorded"}
                  </Text>
                  <Text style={styles.label}>Problems or unusual events</Text>
                  <Text selectable style={styles.note}>
                    {entry.problems.trim() || "None recorded"}
                  </Text>
                  <Text style={styles.label}>Corrective action</Text>
                  <Text selectable style={styles.note}>
                    {entry.actions.trim() || "None recorded"}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colours.line,
    backgroundColor: colours.card,
  },
  control: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heading: { fontSize: 16, fontWeight: "800", color: colours.ink, flexShrink: 1 },
  label: { color: colours.ink, fontWeight: "700", fontSize: 14 },
  help: { color: colours.muted, fontSize: 13, lineHeight: 19 },
  note: { color: colours.ink, fontSize: 14, lineHeight: 20 },
  list: { gap: 10, paddingTop: 8 },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  action: {
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 10,
    minHeight: 48,
    padding: 10,
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  active: { backgroundColor: colours.ink },
  activeLabel: { color: colours.card },
  entry: { borderTopWidth: 1, borderColor: colours.line },
  entryButton: { paddingVertical: 12, minHeight: 48, gap: 2 },
  notes: { gap: 6, paddingBottom: 14 },
});
