const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Mapping = {
  dishbeeLocationId: string;
  haccoraLocationId: string;
  active: true;
};

export function validateDishbeeMappings(
  locations: readonly { id: string; name: string }[],
  values: Readonly<Record<string, string>>,
): { ok: true; mappings: Mapping[] } | { ok: false; message: string } {
  const mappings: Mapping[] = [];
  const seen = new Set<string>();
  for (const location of locations) {
    const raw = (values[location.id] ?? "").trim();
    if (!raw) continue;
    if (!uuidPattern.test(raw)) {
      return { ok: false, message: `Enter a valid Dishbee location UUID for ${location.name}.` };
    }
    const dishbeeLocationId = raw.toLowerCase();
    if (seen.has(dishbeeLocationId)) {
      return { ok: false, message: "Each Dishbee location must map to only one Haccora premises." };
    }
    seen.add(dishbeeLocationId);
    mappings.push({ dishbeeLocationId, haccoraLocationId: location.id, active: true });
  }
  if (!mappings.length) {
    return { ok: false, message: "Map at least one Haccora premises to a Dishbee location UUID." };
  }
  return { ok: true, mappings };
}

export function dishbeeDeliveryLabel(
  runtime: {
    status?: string;
    lastEventAt?: string | null;
    lastError?: string | null;
  } | null,
): string {
  if (!runtime) return "Owner setup required";
  if (runtime.status === "paused") return "Connection paused";
  if (runtime.status === "revoked") return "Connection revoked";
  if (runtime.status === "testing") return "Connection in testing";
  if (runtime.status !== "live") return "Owner setup required";
  if (runtime.lastError) return "Delivery issue reported";
  if (!runtime.lastEventAt || !Number.isFinite(Date.parse(runtime.lastEventAt))) {
    return "Configured · awaiting event";
  }
  return "Event received · verify freshness";
}

export type DishbeeRuntime = {
  connectionId: string;
  dishbeeTenantId: string;
  status: "testing" | "live" | "paused" | "revoked";
  lastEventAt: string | null;
  lastError: string | null;
  locations: Array<{ dishbeeLocationId: string; haccoraLocationId: string; active: boolean }>;
};

type RuntimeEvidence =
  | { available: false; runtime: null; setupAvailable: null }
  | { available: true; runtime: DishbeeRuntime | null; setupAvailable: boolean | null };

const unavailable: RuntimeEvidence = { available: false, runtime: null, setupAvailable: null };
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export async function readDishbeeRuntime(
  fetchRuntime: () => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<RuntimeEvidence> {
  try {
    const { data, error } = await fetchRuntime();
    if (error || !record(data)) return unavailable;
    // Older status responses establish evidence, but not permission to activate.
    if (data.setupAvailable !== undefined && typeof data.setupAvailable !== "boolean") {
      return unavailable;
    }
    const setupAvailable = typeof data.setupAvailable === "boolean" ? data.setupAvailable : null;
    if (Object.keys(data).every((key) => key === "setupAvailable")) {
      return { available: true, runtime: null, setupAvailable };
    }
    const { connectionId, dishbeeTenantId, status, lastEventAt, lastError, locations } = data;
    if (
      typeof connectionId !== "string" ||
      !uuidPattern.test(connectionId) ||
      typeof dishbeeTenantId !== "string" ||
      !uuidPattern.test(dishbeeTenantId) ||
      (status !== "testing" && status !== "live" && status !== "paused" && status !== "revoked") ||
      (lastEventAt !== null &&
        (typeof lastEventAt !== "string" || !Number.isFinite(Date.parse(lastEventAt)))) ||
      (lastError !== null && typeof lastError !== "string") ||
      !Array.isArray(locations)
    ) {
      return unavailable;
    }
    const seenDishbee = new Set<string>();
    const seenHaccora = new Set<string>();
    const mappings: DishbeeRuntime["locations"] = [];
    for (const row of locations) {
      if (
        !record(row) ||
        typeof row.dishbeeLocationId !== "string" ||
        !uuidPattern.test(row.dishbeeLocationId) ||
        typeof row.haccoraLocationId !== "string" ||
        !uuidPattern.test(row.haccoraLocationId) ||
        typeof row.active !== "boolean"
      ) {
        return unavailable;
      }
      const dishbeeLocationId = row.dishbeeLocationId.toLowerCase();
      const haccoraLocationId = row.haccoraLocationId.toLowerCase();
      if (seenDishbee.has(dishbeeLocationId) || seenHaccora.has(haccoraLocationId)) {
        return unavailable;
      }
      seenDishbee.add(dishbeeLocationId);
      seenHaccora.add(haccoraLocationId);
      mappings.push({ dishbeeLocationId, haccoraLocationId, active: row.active });
    }
    return {
      available: true,
      setupAvailable,
      runtime: {
        connectionId,
        dishbeeTenantId,
        status,
        lastEventAt,
        lastError,
        locations: mappings,
      },
    };
  } catch {
    return unavailable;
  }
}
