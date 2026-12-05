type Relationship = { id: string; name: string; mode: "independent" | "managed" };
type Branch = {
  id: string;
  name: string;
  openChecks: number;
  temperatureExceptions: number;
  openActions: number;
};
type Franchise = Relationship & {
  available: boolean;
  activePremises: number | null;
  openActions: number | null;
};
export type BusinessNetwork = {
  day: string;
  asOf: string;
  branches: Branch[];
  franchisees: Franchise[];
  headquarters: Relationship | null;
  pendingInvitations: number;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid network summary");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid network text");
  return value;
}

function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("Invalid network count");
  }
  return value;
}

function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error("Missing network rows");
  const parsed = value.map(object);
  const ids = parsed.map((row) => text(row.id));
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate network rows");
  return parsed;
}

function relationship(row: Record<string, unknown>): Relationship {
  if (row.mode !== "independent" && row.mode !== "managed") {
    throw new Error("Invalid relationship mode");
  }
  return { id: text(row.id), name: text(row.name), mode: row.mode };
}

export function decodeBusinessNetwork(value: unknown, organizationId: string): BusinessNetwork {
  const root = object(value);
  if (!organizationId || root.organization_id !== organizationId) {
    throw new Error("Network workspace mismatch");
  }
  const day = text(root.day);
  const asOf = text(root.as_of);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(asOf))) {
    throw new Error("Invalid network timestamps");
  }
  return {
    day,
    asOf,
    branches: rows(root.branches).map((row) => ({
      id: text(row.id),
      name: text(row.name),
      openChecks: count(row.open_checks),
      temperatureExceptions: count(row.temperature_exceptions),
      openActions: count(row.open_actions),
    })),
    franchisees: rows(root.franchisees).map((row) => {
      if (row.service_status !== "active" && row.service_status !== "unavailable") {
        throw new Error("Invalid franchise status");
      }
      const available = row.service_status === "active";
      if (!available && (row.active_premises !== null || row.open_actions !== null)) {
        throw new Error("Unavailable franchise counts must be withheld");
      }
      return {
        ...relationship(row),
        available,
        activePremises: available ? count(row.active_premises) : null,
        openActions: available ? count(row.open_actions) : null,
      };
    }),
    headquarters: root.headquarters === null ? null : relationship(object(root.headquarters)),
    pendingInvitations: rows(root.invites).length,
  };
}

export function networkTotals(network: BusinessNetwork) {
  const ownPremises = network.branches.length;
  const linkedPremises = network.franchisees.reduce(
    (sum, item) => sum + (item.activePremises ?? 0),
    0,
  );
  const unavailable = network.franchisees.filter((item) => !item.available).length;
  return {
    ownPremises,
    linkedPremises,
    visiblePremises: ownPremises + linkedPremises,
    unavailable,
    ownOpenActions: network.branches.reduce((sum, branch) => sum + branch.openActions, 0),
    linkedOpenActions: network.franchisees.reduce((sum, item) => sum + (item.openActions ?? 0), 0),
  };
}
