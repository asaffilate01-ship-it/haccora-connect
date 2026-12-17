export const CHECK_KINDS = [
  "opening",
  "hygiene",
  "temperature",
  "cleaning",
  "closing",
  "goods",
  "production",
  "daily",
] as const;

export type CheckScope = { organizationId: string; locationId: string };
export type CheckRecord = {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  user_id: string;
  title: string;
  kind: string;
  status: string;
  note: string | null;
  created_at: string;
  completed_at: string | null;
  idempotency_key: string | null;
};

const text = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const date = (value: unknown): value is string =>
  typeof value === "string" &&
  /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) &&
  Number.isFinite(Date.parse(value));

export function parseCheckDraft(title: string, kind: string, note: string) {
  const cleaned = title.trim();
  const evidence = note.trim();
  if (
    !cleaned ||
    cleaned.length > 160 ||
    evidence.length > 500 ||
    !CHECK_KINDS.some((k) => k === kind)
  ) {
    throw new Error("Enter a check title, valid category and optional note.");
  }
  return { title: cleaned, kind, note: evidence || null };
}

export function verifyCheckRecord(value: unknown, scope: CheckScope): CheckRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid check");
  const row = value as CheckRecord;
  if (
    !scope.organizationId ||
    !scope.locationId ||
    row.organization_id !== scope.organizationId ||
    row.location_id !== scope.locationId ||
    !text(row.id) ||
    !text(row.user_id) ||
    !text(row.title) ||
    !text(row.kind) ||
    !text(row.status) ||
    !date(row.created_at) ||
    (row.note !== null && typeof row.note !== "string") ||
    (row.idempotency_key !== null && !text(row.idempotency_key)) ||
    (row.completed_at !== null && !date(row.completed_at)) ||
    (row.status === "completed" && !date(row.completed_at))
  ) {
    throw new Error("Check evidence or scope could not be verified");
  }
  return row;
}

export function mayCompleteCheck(
  row: CheckRecord,
  scope: CheckScope,
  actor: string,
  active: boolean,
) {
  return (
    active &&
    !!actor &&
    row.organization_id === scope.organizationId &&
    row.location_id === scope.locationId &&
    row.user_id === actor &&
    row.status === "pending" &&
    row.completed_at === null
  );
}

export function matchesCheckSubmission(
  value: unknown,
  scope: CheckScope,
  expected: Partial<CheckRecord>,
) {
  try {
    const record = verifyCheckRecord(value, scope);
    return Object.entries(expected).every(
      ([key, field]) => record[key as keyof CheckRecord] === field,
    );
  } catch {
    return false;
  }
}
