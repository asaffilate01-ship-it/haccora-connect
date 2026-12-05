import scenarios from "../../shared/uk-demo-scenarios.json";

export const sandboxRoles = [
  "owner",
  "manager",
  "chef",
  "staff",
  "inspector",
  "platform_owner",
  "platform_support",
  "platform_auditor",
] as const;
export type SandboxRole = (typeof sandboxRoles)[number];

export const sandboxModules = [
  { id: "checks", title: "Daily checks", item: "Opening kitchen checks", action: "Record check" },
  { id: "temperature", title: "Temperatures", item: "Fridge reading", action: "Record reading" },
  { id: "cleaning", title: "Cleaning", item: "Preparation surfaces", action: "Complete task" },
  { id: "haccp", title: "HACCP", item: "Cooling control review", action: "Review control" },
  { id: "goods-in", title: "Goods in", item: "Chilled delivery", action: "Review delivery" },
  { id: "allergens", title: "Allergens", item: "Recipe allergen review", action: "Review recipe" },
  { id: "stock", title: "Stock", item: "Ingredient stock count", action: "Record count" },
  { id: "expiry", title: "Expiry", item: "Date label review", action: "Review date label" },
  {
    id: "training",
    title: "Staff training",
    item: "Food safety induction",
    action: "Record training",
  },
  { id: "equipment", title: "Equipment", item: "Fridge maintenance", action: "Log maintenance" },
  {
    id: "actions",
    title: "Corrective actions",
    item: "Review temperature exception",
    action: "Review action",
  },
  {
    id: "audits",
    title: "Inspection & audit",
    item: "Practice inspection",
    action: "Record review",
  },
  { id: "documents", title: "Evidence", item: "Practice evidence note", action: "Record evidence" },
  {
    id: "incidents",
    title: "Incidents",
    item: "Practice incident report",
    action: "Record incident",
  },
  { id: "menu", title: "Menu & recipes", item: "Recipe review", action: "Review menu" },
  { id: "rota", title: "Rota", item: "Shift coverage", action: "Review rota" },
  { id: "suppliers", title: "Suppliers", item: "Supplier review", action: "Review supplier" },
  { id: "waste", title: "Waste", item: "Food waste log", action: "Record waste" },
  { id: "labels", title: "PPDS labels", item: "Label review", action: "Review label" },
  {
    id: "franchise",
    title: "Business network",
    item: "Franchise standards review",
    action: "Review standards",
  },
  {
    id: "billing",
    title: "Subscription",
    item: "Training plan: Group",
    action: "Review mock plan",
  },
  {
    id: "integrations",
    title: "Integrations",
    item: "Test connection review",
    action: "Review connection",
  },
  {
    id: "organisation",
    title: "Organisation & team",
    item: "Team role review",
    action: "Review role",
  },
] as const;
export type SandboxModule = (typeof sandboxModules)[number]["id"];

type Business = { id: string; name: string; type: string; sites: string[] };
type Evidence = {
  id: string;
  business: string;
  site: string;
  module: SandboxModule;
  title: string;
  result: "recorded" | "review" | "resolved";
  note: string;
  actor: SandboxRole;
  created: string;
};
export type SandboxState = {
  businesses: Business[];
  business: string;
  site: string;
  role: SandboxRole;
  records: Evidence[];
};
const platformRoles = ["platform_owner", "platform_support", "platform_auditor"];
const managementModules = ["franchise", "billing", "integrations", "organisation", "rota"];
const staffModules = [
  "checks",
  "temperature",
  "cleaning",
  "goods-in",
  "stock",
  "expiry",
  "waste",
  "incidents",
  "documents",
];
const inspectorModules = [
  "checks",
  "temperature",
  "cleaning",
  "haccp",
  "goods-in",
  "allergens",
  "expiry",
  "training",
  "equipment",
  "actions",
  "audits",
  "documents",
  "incidents",
  "labels",
];

export function visibleSandboxModules(role: SandboxRole) {
  if (platformRoles.includes(role))
    return sandboxModules.filter((item) => managementModules.includes(item.id));
  if (role === "inspector")
    return sandboxModules.filter((item) => inspectorModules.includes(item.id));
  if (role === "staff") return sandboxModules.filter((item) => staffModules.includes(item.id));
  if (role === "chef") return sandboxModules.filter((item) => !managementModules.includes(item.id));
  return sandboxModules;
}

export function canRecordSandbox(role: SandboxRole, module: SandboxModule): boolean {
  return (
    role !== "inspector" &&
    role !== "platform_auditor" &&
    visibleSandboxModules(role).some((item) => item.id === module)
  );
}

function initialEvidence(business: Business): Evidence[] {
  return business.sites.flatMap((site, index) =>
    (["checks", "temperature", "cleaning", "goods-in"] as const).map((module, row) => ({
      id: business.id + "-" + index + "-" + row,
      business: business.id,
      site,
      module,
      title: sandboxModules.find((item) => item.id === module)!.item,
      result: module === "temperature" ? "review" : "recorded",
      note:
        module === "temperature"
          ? "Practice reading: 8°C; investigate the fictional fridge."
          : "Fictional example.",
      actor: "chef",
      created: new Date().toISOString(),
    })),
  );
}

export function initialSandboxState(): SandboxState {
  const businesses = scenarios
    .filter((scenario) => scenario.id !== "new-business")
    .map(({ id, name, type, sites }) => ({ id, name, type, sites: [...sites] }));
  return {
    businesses,
    business: businesses[0].id,
    site: businesses[0].sites[0],
    role: "owner",
    records: businesses.flatMap(initialEvidence),
  };
}

function plainText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  if (!clean || clean.length > max || Array.from(clean).some((char) => char.charCodeAt(0) < 32))
    return null;
  return clean;
}

export function applySandboxAction(
  state: SandboxState,
  input: Record<string, unknown>,
): SandboxState | null {
  if (input.action === "switch") {
    const business = state.businesses.find((item) => item.id === input.business);
    const role = sandboxRoles.find((item) => item === input.role);
    const site = business?.sites.find((item) => item === input.site);
    if (!business || !role || !site) return null;
    return { ...state, business: business.id, role, site };
  }
  if (input.action === "reset") return initialSandboxState();
  if (input.action === "add-business") {
    const name = plainText(input.name, 80);
    const site = plainText(input.site, 60);
    if (
      state.role !== "owner" ||
      !name ||
      !site ||
      state.businesses.some((item) => item.id === "new-business")
    )
      return null;
    const business = { id: "new-business", name, type: "Your practice business", sites: [site] };
    return { ...state, businesses: [...state.businesses, business], business: business.id, site };
  }
  if (input.action !== "record" || state.records.length >= 180) return null;
  const module = sandboxModules.find((item) => item.id === input.module);
  const title = plainText(input.title, 100);
  const note = plainText(input.note, 250);
  const result = input.result;
  if (!module || !title || !note || !canRecordSandbox(state.role, module.id)) return null;
  if (result !== "recorded" && result !== "review" && result !== "resolved") return null;
  if (module.id !== "actions" && result === "resolved") return null;
  const evidence: Evidence = {
    id: crypto.randomUUID(),
    business: state.business,
    site: state.site,
    module: module.id,
    title,
    result,
    note,
    actor: state.role,
    created: new Date().toISOString(),
  };
  return { ...state, records: [...state.records, evidence] };
}

export function sandboxSnapshot(state: SandboxState) {
  const modules = visibleSandboxModules(state.role).map((item) => ({
    ...item,
    writable: canRecordSandbox(state.role, item.id),
  }));
  const records = state.records.filter(
    (record) =>
      record.business === state.business &&
      record.site === state.site &&
      modules.some((module) => module.id === record.module),
  );
  return {
    businesses: state.businesses,
    business: state.business,
    site: state.site,
    role: state.role,
    modules,
    records,
    roles: sandboxRoles,
  };
}
