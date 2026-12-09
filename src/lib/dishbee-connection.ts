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
  if (!runtime || runtime.status !== "live") return "Owner setup required";
  if (runtime.lastError) return "Delivery issue reported";
  if (!runtime.lastEventAt || !Number.isFinite(Date.parse(runtime.lastEventAt))) {
    return "Configured · awaiting event";
  }
  return "Event received · verify freshness";
}
