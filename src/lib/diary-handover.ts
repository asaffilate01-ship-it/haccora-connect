import { supabase } from "@/integrations/supabase/haccora-client";
import { DIARY_FIELDS, draftFromDiary, validDiaryDate, type DiaryRecord } from "./diary-integrity";
import { operationalDate } from "./operational-day";

export const handoverFilters = ["All entries", "Sign-off review", "Reported problems"] as const;
export type HandoverFilter = (typeof handoverFilters)[number];

type ScopedDiary = DiaryRecord & { organization_id: string; location_id: string };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function diaryDateLabel(day: string) {
  return dateFormat.format(new Date(day + "T00:00:00Z"));
}

function signatureStatus(row: ScopedDiary) {
  if (row.signed_off_at === null && row.signed_off_by === null) return "Awaiting sign-off";
  if (
    row.signed_off_by?.trim() &&
    row.signed_off_at &&
    Number.isFinite(Date.parse(row.signed_off_at))
  ) {
    return "Signed off";
  }
  return "Incomplete signature";
}

function handoverEntry(row: ScopedDiary) {
  const draft = draftFromDiary(row);
  return {
    id: row.id,
    day: row.diary_date,
    signature: signatureStatus(row),
    reportedProblem: Boolean(draft.problems.trim()),
    ...draft,
  };
}

export type HandoverEntry = ReturnType<typeof handoverEntry>;

export function matchesHandoverFilter(entry: HandoverEntry, filter: HandoverFilter) {
  if (filter === "Sign-off review") return entry.signature !== "Signed off";
  if (filter === "Reported problems") return entry.reportedProblem;
  return true;
}

export function prepareHandovers(
  rows: ScopedDiary[] | null,
  count: number | null,
  organizationId: string,
  locationId: string,
  from: string,
  to: string,
) {
  if (!rows || count !== rows.length || count > 30) throw new Error("Incomplete diary history");
  const days = new Set<string>();
  const ids = new Set<string>();
  const entries = rows.map((row) => {
    if (
      row.organization_id !== organizationId ||
      row.location_id !== locationId ||
      !validDiaryDate(row.diary_date, to) ||
      row.diary_date < from ||
      typeof row.problems !== "string" ||
      typeof row.corrective_actions !== "string" ||
      !row.id ||
      ids.has(row.id) ||
      days.has(row.diary_date)
    ) {
      throw new Error("Invalid diary history");
    }
    days.add(row.diary_date);
    ids.add(row.id);
    return handoverEntry(row);
  });
  return { from, to, entries: entries.sort((a, b) => b.day.localeCompare(a.day)) };
}

export async function loadDiaryHandovers(organizationId: string, locationId: string) {
  const now = new Date();
  const from = operationalDate(now, "Europe/London", -29);
  const to = operationalDate(now, "Europe/London");
  const { data, error, count } = await supabase
    .from("daily_diary_entries")
    .select(`${DIARY_FIELDS},organization_id,location_id`, { count: "exact" })
    .eq("organization_id", organizationId)
    .eq("location_id", locationId)
    .gte("diary_date", from)
    .lte("diary_date", to)
    .order("diary_date", { ascending: false })
    .limit(30);
  if (error) throw error;
  return prepareHandovers(data, count, organizationId, locationId, from, to);
}
