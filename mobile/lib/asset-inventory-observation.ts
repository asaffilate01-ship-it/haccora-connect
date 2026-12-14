import type { AssetLink } from "./asset-workspace";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isAssetWorkspaceId = (value: unknown): value is string =>
  typeof value === "string" && uuid.test(value);

export type AssetObservation = {
  id: string;
  assignmentId: string;
  kind: "expected" | "contents";
  name: string;
  unit: string;
  reference: number | null;
  count: number;
  variance: number | null;
  recordedAt: string;
};

export type AssetObservations = {
  canRecord: boolean;
  observations: AssetObservation[];
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid count evidence");
  }
  return value as Record<string, unknown>;
}

function quantity(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1000000000;
}

export function decodeAssetObservations(input: unknown, assetId: string): AssetObservations {
  const root = object(input);
  if (
    !isAssetWorkspaceId(assetId) ||
    root.assetId !== assetId ||
    typeof root.canRecord !== "boolean" ||
    !Array.isArray(root.observations) ||
    root.observations.length > 500
  ) {
    throw new Error("Count evidence unavailable");
  }
  const seen = new Set<string>();
  const observations = root.observations.map((input): AssetObservation => {
    const row = object(input);
    if (
      !isAssetWorkspaceId(row.id) ||
      !isAssetWorkspaceId(row.assignment_id) ||
      seen.has(row.assignment_id) ||
      (row.source_kind !== "expected" && row.source_kind !== "contents") ||
      typeof row.product_name !== "string" ||
      !row.product_name.trim() ||
      typeof row.unit !== "string" ||
      !row.unit.trim() ||
      !quantity(row.counted_qty) ||
      (row.reference_qty !== null && !quantity(row.reference_qty)) ||
      (row.source_kind === "expected" && row.reference_qty === null) ||
      typeof row.recorded_at !== "string" ||
      !Number.isFinite(Date.parse(row.recorded_at))
    ) {
      throw new Error("Malformed count observation");
    }
    const reference = row.reference_qty;
    const count = row.counted_qty;
    const variance = row.variance;
    if (
      reference === null
        ? variance !== null
        : typeof variance !== "number" ||
          !Number.isFinite(variance) ||
          Math.abs(variance - (count - reference)) > 0.000001
    ) {
      throw new Error("Count variance unavailable");
    }
    seen.add(row.assignment_id);
    return {
      id: row.id,
      assignmentId: row.assignment_id,
      kind: row.source_kind,
      name: row.product_name,
      unit: row.unit,
      reference,
      count,
      variance: variance as number | null,
      recordedAt: row.recorded_at,
    };
  });
  return { canRecord: root.canRecord, observations };
}

/** Only active linked sources are countable; earliest recorded expiry first. */
export function countableAssetLinks(links: readonly AssetLink[], search = ""): AssetLink[] {
  const query = search.trim().toLowerCase();
  return links
    .filter(
      (link) =>
        link.active &&
        (link.kind === "expected" || link.kind === "contents") &&
        !!link.unit?.trim() &&
        [link.name, link.batch ?? "", link.unit ?? ""].join(" ").toLowerCase().includes(query),
    )
    .sort(
      (a, b) =>
        (a.kind === b.kind ? 0 : a.kind === "contents" ? -1 : 1) ||
        (a.expires_on ?? "9999").localeCompare(b.expires_on ?? "9999") ||
        a.name.localeCompare(b.name, "en-GB") ||
        a.id.localeCompare(b.id),
    );
}

export function countObservationLabel(observation: AssetObservation): string {
  if (observation.variance === null) return "Reference quantity unknown — review";
  if (observation.variance === 0) return "Matched recorded reference at count";
  const sign = observation.variance > 0 ? "+" : "";
  return "Variance " + sign + observation.variance + " " + observation.unit + " — review";
}
