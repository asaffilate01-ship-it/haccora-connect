// Postgres jsonb can reorder object keys. Array order is significant.
function equalJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => equalJson(v, b[i]));
  if (Array.isArray(b)) return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(
      ([k, v]) => Object.hasOwn(b, k) && equalJson(v, (b as Record<string, unknown>)[k]),
    )
  );
}

export function replayDecision(
  row: {
    haccora_location_id: string | null;
    event_type: string;
    subject_id: string;
    subject_type: string;
    payload: unknown;
    status: string;
    target_id: string | null;
    target_table: string | null;
  },
  event: { eventType: string; subjectId: string; subjectType: string; payload: unknown },
  locationId: string,
) {
  if (
    row.haccora_location_id !== locationId ||
    row.event_type !== event.eventType ||
    row.subject_id !== event.subjectId ||
    row.subject_type !== event.subjectType ||
    !equalJson(row.payload, event.payload)
  )
    return "conflict";
  if (row.status === "processed" && row.target_id && row.target_table) return "duplicate";
  if (row.status === "failed" && !row.target_id && !row.target_table) return "retry";
  return "unconfirmed";
}
