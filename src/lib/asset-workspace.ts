export type AssetLinkKind = "expected" | "contents" | "cleaning";
export type DayPhase = "opening" | "closing";
export type AssetLink = {
  id: string;
  kind: AssetLinkKind;
  name: string;
  unit: string | null;
  quantity: number | null;
  expires_on: string | null;
  batch: string | null;
  instruction: string | null;
  active: boolean;
};
export type AssetChoice = Pick<AssetLink, "id" | "kind" | "name" | "unit" | "expires_on">;
export type DayCheck = {
  id: string;
  phase: DayPhase;
  outcome: "pass" | "fail";
  recorded_at: string;
  recorded_by_name: string;
  measured_value: number | null;
  measured_unit: string | null;
};
export type AssetWorkspace = {
  assetId: string;
  day: string;
  canManage: boolean;
  canRecord: boolean;
  links: AssetLink[];
  choices: AssetChoice[];
  checks: DayCheck[];
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isAssetWorkspaceId = (value: unknown): value is string =>
  typeof value === "string" && uuid.test(value);
const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Asset workspace unavailable");
  }
  return value as Record<string, unknown>;
};
const string = (value: unknown): string => {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid asset evidence");
  return value;
};
const nullableString = (value: unknown) => (value === null ? null : string(value));
const number = (value: unknown): number | null => {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Invalid quantity");
  return value;
};
const date = (value: unknown): string => {
  const text = string(value);
  const time = Date.parse(text + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(text) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== text
  ) {
    throw new Error("Invalid date");
  }
  return text;
};
const kind = (value: unknown): AssetLinkKind => {
  if (value !== "expected" && value !== "contents" && value !== "cleaning") {
    throw new Error("Invalid assignment kind");
  }
  return value;
};
function rows<T>(input: unknown, max: number, parse: (row: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(input) || input.length > max) throw new Error("Incomplete asset evidence");
  const seen = new Set<string>();
  return input.map((value) => {
    const row = record(value);
    if (!isAssetWorkspaceId(row.id) || seen.has(row.id)) throw new Error("Invalid evidence ID");
    seen.add(row.id);
    return parse(row);
  });
}
const choice = (r: Record<string, unknown>): AssetChoice => ({
  id: r.id as string,
  kind: kind(r.kind),
  name: string(r.name),
  unit: nullableString(r.unit),
  expires_on: r.expires_on === null ? null : date(r.expires_on),
});

export function decodeAssetWorkspace(input: unknown, assetId: string): AssetWorkspace {
  const root = record(input);
  if (
    !isAssetWorkspaceId(assetId) ||
    root.assetId !== assetId ||
    typeof root.canManage !== "boolean" ||
    typeof root.canRecord !== "boolean"
  ) {
    throw new Error("Asset scope unavailable");
  }
  const links = rows(root.links, 500, (r): AssetLink => {
    const base = choice(r);
    const quantity = number(r.quantity);
    if (
      typeof r.active !== "boolean" ||
      (quantity !== null && (quantity < 0 || quantity > 1000000000)) ||
      (base.kind === "expected" && quantity === null) ||
      (base.kind === "contents" && base.expires_on === null)
    ) {
      throw new Error("Invalid asset assignment");
    }
    return {
      ...base,
      quantity,
      batch: nullableString(r.batch),
      instruction: nullableString(r.instruction),
      active: r.active,
    };
  });
  const choices = rows(root.choices, 1000, choice);
  const phases = new Set<DayPhase>();
  const checks = rows(root.checks, 2, (r): DayCheck => {
    if (
      (r.phase !== "opening" && r.phase !== "closing") ||
      phases.has(r.phase) ||
      (r.outcome !== "pass" && r.outcome !== "fail") ||
      typeof r.recorded_at !== "string" ||
      !Number.isFinite(Date.parse(r.recorded_at))
    ) {
      throw new Error("Invalid check evidence");
    }
    phases.add(r.phase);
    return {
      id: r.id as string,
      phase: r.phase,
      outcome: r.outcome,
      recorded_at: r.recorded_at,
      recorded_by_name: string(r.recorded_by_name),
      measured_value: number(r.measured_value),
      measured_unit: nullableString(r.measured_unit),
    };
  });
  if (!root.canManage && choices.length) throw new Error("Unexpected setup evidence");
  return {
    assetId,
    day: date(root.day),
    canManage: root.canManage,
    canRecord: root.canRecord,
    links,
    choices,
    checks,
  };
}

export const assetLinkLabels: Record<AssetLinkKind, string> = {
  expected: "Expected stock",
  contents: "Recorded contents and expiry",
  cleaning: "Assigned cleaning methods",
};
export const coldStorage = (category: string | null) =>
  ["fridge", "freezer", "chiller", "cold_room", "walk_in_fridge", "walk_in_freezer"].includes(
    (category ?? "").toLowerCase(),
  );
export function assetQuantity(value: string, max = 1000000000): number | null {
  if (!/^\d+(?:\.\d{1,3})?$/.test(value.trim())) return null;
  const quantity = Number(value);
  return Number.isFinite(quantity) && quantity >= 0 && quantity <= max ? quantity : null;
}
export function checkReading(value: string): number | null {
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const reading = Number(value);
  return Number.isFinite(reading) && reading >= -100 && reading <= 200 ? reading : null;
}
export function assetExpiryLabel(expiry: string | null, day: string): string {
  if (!expiry) return "Expiry not recorded";
  if (expiry < day) return "Past recorded expiry — review";
  if (expiry === day) return "Recorded expiry today";
  return "Recorded expiry " + expiry;
}
