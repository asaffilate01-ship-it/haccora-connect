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
  {
    id: "traceability",
    title: "Batch traceability",
    item: "Trace a received batch",
    action: "Save trace",
  },
  {
    id: "recalls",
    title: "Mock recalls",
    item: "Practice batch recall",
    action: "Open mock recall",
  },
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

const lessons: Record<SandboxModule, readonly [string, string, string, string]> = {
  checks: [
    "Opening check",
    "Check the fictional kitchen before service. Record whether the opening check passed; an exception goes to the manager's action queue.",
    "Handwash station stocked; preparation area clear.",
    "Review the timestamp and switch to manager to investigate a failed check.",
  ],
  temperature: [
    "Cold storage",
    "The fictional fridge has an internal training target of 5°C. Enter a reading; above the target automatically opens an exception.",
    "Example: 8°C, door seal needs checking. Keep affected food on hold pending assessment.",
    "Open Corrective actions, investigate and record the resolution. The original reading stays in the evidence register.",
  ],
  cleaning: [
    "Cleaning routine",
    "Review the assigned surface and record what was cleaned and checked. Mark any incomplete work for follow-up.",
    "Preparation bench cleaned; visual inspection passed.",
    "Switch to inspector to review the saved evidence without editing it.",
  ],
  haccp: [
    "HACCP control",
    "Review a fictional cooling control and note the monitoring method and corrective response. This is a practice review, not an approved plan.",
    "Review cooling log and confirm supervisor escalation steps.",
    "Check the evidence register and corrective actions before a mock inspection.",
  ],
  "goods-in": [
    "Delivery and stock",
    "Enter a fictional batch reference and received quantity. Accepted deliveries create a linked stock receipt automatically; deliveries needing review are held out of stock.",
    "Supplier practice delivery; packaging intact and temperature checked.",
    "Open Stock to see the receipt, or Corrective actions if the delivery was flagged.",
  ],
  allergens: [
    "Allergen information",
    "Select a current fictional recipe version and review its supplier information. A discrepancy blocks the label review until corrected and re-reviewed. This is not actual allergen advice.",
    "Example: check a sauce label against the recipe ingredient list.",
    "Save a satisfactory review before practising PPDS label review. A newer recipe version requires a fresh review.",
  ],
  stock: [
    "Inventory and traceability",
    "Inspect receipt records generated by accepted deliveries. For a stock-count exercise, use the batch reference and quantity.",
    "Count the fictional batch and reconcile it with the receipt.",
    "Export the register to review the linked source record; flag discrepancies for follow-up.",
  ],
  traceability: [
    "Trace a received batch",
    "Choose an accepted delivery with a linked stock receipt. Confirm the fictional batch reference and record the trace.",
    "Match the delivery reference and received quantity to its stock receipt.",
    "Switch to manager and open Mock recalls for the traced batch.",
  ],
  recalls: [
    "Mock recall and containment",
    "Select a traced batch and record a fictional containment plan. This opens a linked corrective action; no real recall notices are sent.",
    "Isolate the fictional batch, review affected records and document who would be notified.",
    "Resolve the case in Corrective actions. Switch to inspector to review the trace and mock recall.",
  ],
  expiry: [
    "Date labelling",
    "Review a fictional use-by label against the product record. Flag a discrepancy instead of extending a date.",
    "Check sample batch label; segregate any uncertain product.",
    "Open Corrective actions for the flagged batch.",
  ],
  training: [
    "Staff induction",
    "Review a fictional staff induction and record a practice training acknowledgment. It is not an accredited qualification.",
    "Team member demonstrated handwashing and escalation procedure.",
    "Switch to a manager to see the saved evidence in the same premises.",
  ],
  equipment: [
    "Equipment maintenance",
    "Record a fictional asset inspection. If equipment requires attention, open a linked corrective action.",
    "Inspect fridge door seal and probe condition.",
    "Review corrective actions, then record a follow-up in the same premises.",
  ],
  actions: [
    "Exception resolution",
    "Choose an open case and enter the fictional investigation and action taken. Only an owner, manager or chef can close cases in this exercise.",
    "Investigate the cause, record the disposition of affected stock and recheck the equipment.",
    "Inspect the original exception and the linked closure; neither is deleted.",
  ],
  audits: [
    "Inspection readiness",
    "Review fictional records and record a practice internal audit observation. An issue can be flagged to the action queue.",
    "Opening checks and cold storage records reviewed; follow-up needed on missing entry.",
    "Switch to inspector for read-only evidence and export a training CSV.",
  ],
  documents: [
    "Evidence register",
    "Record a practice evidence note linked to the current premises. No real documents or uploads are required.",
    "Fictional training certificate reference and review date.",
    "Use the evidence register and export; this exercise does not issue a certificate.",
  ],
  incidents: [
    "Incident reporting",
    "Log a fictional incident, immediate control and escalation. Flag it for follow-up when appropriate.",
    "Sample spill isolated; area cleaned and manager notified.",
    "Review the linked corrective action and close it with investigation evidence.",
  ],
  menu: [
    "Recipe review",
    "Enter a fictional dish name and ingredient review. Reusing the same dish name creates a new version and requires a fresh allergen review.",
    "Example recipe version checked against supplier specification.",
    "Open Allergens and PPDS labels to practise related checks.",
  ],
  rota: [
    "Shift coverage",
    "Review fictional opening and closing cover. Record the planned handover and any gap.",
    "Opening lead and closing supervisor allocated in the scenario.",
    "Switch premises in a multi-branch business to compare records.",
  ],
  suppliers: [
    "Supplier approval",
    "Review a fictional supplier's checks, traceability and approval evidence.",
    "Sample supplier reviewed; outstanding certificate escalated.",
    "Record a goods-in exercise using a sample batch reference.",
  ],
  waste: [
    "Waste recording",
    "Record a fictional waste event and the reason. Flag unusual losses for investigation.",
    "Example: damaged packaging segregated and logged as waste.",
    "Compare the stock receipt and waste notes; no real inventory is changed.",
  ],
  labels: [
    "PPDS label review",
    "Select a satisfactory allergen review for the current fictional recipe version. Record the practice label review; it does not approve or print a real label.",
    "Check sample ingredient list against the fictional recipe version.",
    "Switch to inspector to review the recipe, allergen and label evidence. Resolve discrepancies before repeating the exercise.",
  ],
  franchise: [
    "Franchise review",
    "Compare fictional headquarters and partner workspaces. Record the standards review at the selected premises.",
    "Headquarters reviewed the partner's training checklist.",
    "Switch to the franchise partner and compare the separate evidence register.",
  ],
  billing: [
    "Subscription practice",
    "Review a fictional plan, seat and premises allowance. This cannot create a checkout, invoice or real charge.",
    "Sample group plan reviewed; no payment taken.",
    "Switch to the simulated platform auditor for a read-only view.",
  ],
  integrations: [
    "Integration practice",
    "Review a fictional sensor or POS connection, its status and the escalation route. No external API calls are made.",
    "Example connection status reviewed; test-only evidence recorded.",
    "Review the temperature or goods-in lesson to understand the operational link.",
  ],
  organisation: [
    "Team and premises",
    "Review fictional roles and premises; use the business selector or create the additional practice business as owner.",
    "Sample role review: manager supervises, staff record, inspector reviews.",
    "Switch role to compare the available tools and their permissions.",
  ],
};

type Business = { id: string; name: string; type: string; sites: string[] };
export type TrainingAsset = {
  id: string;
  code: string;
  name: string;
  category: string;
  area: string;
  business: string;
  site: string;
  status: "active" | "retired";
  registeredAt?: string;
};
type DeviceLocation =
  | { status: "not-requested" | "unavailable" }
  | {
      status: "provided";
      latitude: number;
      longitude: number;
      accuracy: number;
    };
type AssetEvent =
  "registered" | "scan" | "check" | "maintenance" | "calibration" | "repair" | "retired";
export const trainingQrPrefix = "HACCORA-TRAINING:";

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
  sourceId?: string;
  batch?: string;
  quantity?: number;
  temperatureC?: number;
  exercise?: boolean;
  assessmentOutcome?: "demonstrated" | "repeat";
  learnerRole?: "staff" | "chef";
  assetId?: string;
  eventKind?: AssetEvent;
  scanSource?: "camera" | "image" | "manual";
  scanId?: string;
  deviceAt?: string;
  geo?: DeviceLocation;
  attachment?: {
    id: string;
    mime: string;
    bytes: number;
    sha256: string;
  };
};
type LessonReview = { business: string; site: string; role: SandboxRole; module: SandboxModule };
export type SandboxState = {
  businesses: Business[];
  business: string;
  site: string;
  role: SandboxRole;
  records: Evidence[];
  reviews?: LessonReview[];
  assets?: TrainingAsset[];
};
const platformRoles = ["platform_owner", "platform_support", "platform_auditor"];
const managementModules = ["franchise", "billing", "integrations", "organisation", "rota"];
const staffModules = [
  "checks",
  "temperature",
  "cleaning",
  "goods-in",
  "stock",
  "traceability",
  "training",
  "expiry",
  "waste",
  "incidents",
  "documents",
  "equipment",
];
const inspectorModules = [
  "checks",
  "temperature",
  "cleaning",
  "haccp",
  "goods-in",
  "traceability",
  "recalls",
  "allergens",
  "menu",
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
    return sandboxModules.filter(
      (item) =>
        managementModules.includes(item.id) &&
        (role !== "platform_support" || item.id !== "billing"),
    );
  if (role === "manager") return sandboxModules.filter((item) => item.id !== "billing");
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
    assets: seedTrainingAssets(businesses),
  };
}

function seedTrainingAssets(businesses: Business[]): TrainingAsset[] {
  return businesses
    .filter((business) => business.id !== "new-business")
    .flatMap((business) =>
      business.sites.flatMap((site, index) =>
        [
          ["fridge", "Display / preparation fridge", "Refrigeration", "Cold preparation"],
          ["probe", "Digital temperature probe", "Monitoring", "Goods-in station"],
        ].map(([kind, name, category, area]) => ({
          id: "sample-" + business.id + "-" + (index + 1) + "-" + kind,
          code: "TR-" + business.id.toUpperCase() + "-" + (index + 1) + "-" + kind.toUpperCase(),
          name,
          category,
          area,
          business: business.id,
          site,
          status: "active" as const,
        })),
      ),
    );
}
function assetsFor(state: SandboxState) {
  return state.assets ?? seedTrainingAssets(state.businesses);
}
function mayViewAssets(state: SandboxState) {
  return visibleSandboxModules(state.role).some((module) => module.id === "equipment");
}
function mayManageAssets(state: SandboxState) {
  return state.role === "owner" || state.role === "manager";
}
function scopedAsset(state: SandboxState, id: unknown) {
  if (!mayViewAssets(state)) return undefined;
  return assetsFor(state).find(
    (asset) => asset.id === id && asset.business === state.business && asset.site === state.site,
  );
}
export function trainingAssetLabel(state: SandboxState, id: unknown) {
  const asset = scopedAsset(state, id);
  return asset ? trainingQrPrefix + asset.id : null;
}
function deviceLocation(value: unknown): DeviceLocation | null {
  if (value === undefined || value === null) return { status: "not-requested" };
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const geo = value as Record<string, unknown>;
  if (geo.status === "not-requested" || geo.status === "unavailable") return { status: geo.status };
  if (
    geo.status !== "provided" ||
    typeof geo.latitude !== "number" ||
    typeof geo.longitude !== "number" ||
    typeof geo.accuracy !== "number" ||
    !Number.isFinite(geo.latitude) ||
    !Number.isFinite(geo.longitude) ||
    !Number.isFinite(geo.accuracy) ||
    Math.abs(geo.latitude) > 90 ||
    Math.abs(geo.longitude) > 180 ||
    geo.accuracy < 0 ||
    geo.accuracy > 100000
  )
    return null;
  return {
    status: "provided",
    latitude: Math.round(geo.latitude * 10000) / 10000,
    longitude: Math.round(geo.longitude * 10000) / 10000,
    accuracy: Math.round(geo.accuracy),
  };
}
function deviceTime(value: unknown) {
  if (typeof value !== "string" || value.length > 40) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return undefined;
  return date.toISOString();
}
function appendAssetEvent(
  state: SandboxState,
  asset: TrainingAsset,
  event: AssetEvent,
  title: string,
  note: string,
  input: Record<string, unknown>,
  result: "recorded" | "review" = "recorded",
  scan?: Evidence,
): SandboxState | null {
  if (state.records.length >= 180) return null;
  const geo = deviceLocation(input.geo);
  if (!geo) return null;
  const record: Evidence = {
    id: crypto.randomUUID(),
    assetId: asset.id,
    eventKind: event,
    business: state.business,
    site: state.site,
    module: "equipment",
    title,
    note,
    result,
    actor: state.role,
    created: new Date().toISOString(),
    deviceAt: deviceTime(input.deviceAt),
    geo,
    exercise: event !== "scan" && event !== "registered",
    ...(event === "scan" ? { scanSource: input.scanSource as Evidence["scanSource"] } : {}),
    ...(scan ? { scanId: scan.id, sourceId: scan.id } : {}),
  };
  return { ...state, assets: assetsFor(state), records: [...state.records, record] };
}

function sameSite(state: SandboxState, record: Evidence) {
  return record.business === state.business && record.site === state.site;
}

function acceptedTraceSources(state: SandboxState) {
  return state.records
    .filter(
      (record) =>
        sameSite(state, record) &&
        record.module === "goods-in" &&
        record.result === "recorded" &&
        typeof record.batch === "string" &&
        typeof record.quantity === "number" &&
        state.records.some(
          (receipt) =>
            sameSite(state, receipt) &&
            receipt.module === "stock" &&
            receipt.sourceId === record.id &&
            receipt.batch === record.batch &&
            receipt.quantity === record.quantity,
        ),
    )
    .map((delivery) => {
      const trace = state.records.find(
        (record) =>
          sameSite(state, record) &&
          record.module === "traceability" &&
          record.sourceId === delivery.id,
      );
      const recall = trace
        ? state.records.find(
            (record) =>
              sameSite(state, record) &&
              record.module === "recalls" &&
              record.sourceId === trace.id,
          )
        : undefined;
      return {
        id: delivery.id,
        title: delivery.title,
        batch: delivery.batch!,
        quantity: delivery.quantity!,
        traceId: trace?.id ?? null,
        recalled: Boolean(recall),
      };
    });
}

function recipeReviewChoices(state: SandboxState, module: "allergens" | "labels") {
  if (!canRecordSandbox(state.role, module)) return [];
  const records = state.records.filter((record) => sameSite(state, record));
  const latest = new Map<string, Evidence>();
  for (const record of records) {
    if (record.module === "menu") latest.set(record.title.trim().toLowerCase(), record);
  }
  const issues = new Set(openCases(state).map((record) => record.id));
  const choices: { id: string; title: string }[] = [];
  const newestFirst = [...records].reverse();
  for (const recipe of latest.values()) {
    if (recipe.result !== "recorded" || issues.has(recipe.id)) continue;
    const review = newestFirst.find(
      (record) => record.module === "allergens" && record.sourceId === recipe.id,
    );
    if (module === "allergens") {
      if (!review || (review.result === "review" && !issues.has(review.id))) {
        choices.push({ id: recipe.id, title: recipe.title });
      }
      continue;
    }
    if (!review || review.result !== "recorded" || issues.has(review.id)) continue;
    const label = newestFirst.find(
      (record) => record.module === "labels" && record.sourceId === review.id,
    );
    if (!label || (label.result === "review" && !issues.has(label.id))) {
      choices.push({ id: review.id, title: recipe.title });
    }
  }
  return choices;
}

function mayAssessPractice(role: SandboxRole) {
  return role === "owner" || role === "manager";
}

function practiceCandidates(state: SandboxState) {
  return state.records.filter(
    (record) =>
      sameSite(state, record) &&
      record.exercise === true &&
      (record.actor === "staff" || record.actor === "chef") &&
      !state.records.some(
        (item) => sameSite(state, item) && item.sourceId === record.id && item.assessmentOutcome,
      ),
  );
}

function canCloseIssue(role: SandboxRole) {
  return role === "owner" || role === "manager" || role === "chef";
}

function openCases(state: SandboxState) {
  return state.records.filter(
    (record) =>
      sameSite(state, record) &&
      record.module !== "actions" &&
      record.result === "review" &&
      !state.records.some(
        (item) =>
          sameSite(state, item) && item.result === "resolved" && item.sourceId === record.id,
      ),
  );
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
  if (input.action === "asset-register") {
    const name = plainText(input.name, 80);
    const category = plainText(input.category, 40);
    const area = plainText(input.area, 60);
    const assets = assetsFor(state);
    if (!mayManageAssets(state) || !name || !category || !area || assets.length >= 60) return null;
    const id = crypto.randomUUID();
    const code = "TR-EQ-" + id.slice(0, 8).toUpperCase();
    if (assets.some((asset) => asset.code === code)) return null;
    const asset: TrainingAsset = {
      id,
      code,
      name,
      category,
      area,
      business: state.business,
      site: state.site,
      status: "active",
      registeredAt: new Date().toISOString(),
    };
    return appendAssetEvent(
      { ...state, assets: [...assets, asset] },
      asset,
      "registered",
      "Registered " + code,
      name + " · " + category,
      input,
    );
  }
  if (input.action === "asset-scan") {
    const raw = plainText(input.code, 120);
    if (
      !raw ||
      !mayViewAssets(state) ||
      (input.scanSource !== "camera" &&
        input.scanSource !== "image" &&
        input.scanSource !== "manual")
    )
      return null;
    const asset = assetsFor(state).find(
      (item) =>
        item.business === state.business &&
        item.site === state.site &&
        (raw === trainingQrPrefix + item.id || raw.toUpperCase() === item.code),
    );
    if (!asset) return null;
    return appendAssetEvent(
      state,
      asset,
      "scan",
      "Identified " + asset.code,
      "Training label identified (" + input.scanSource + ").",
      input,
    );
  }
  if (input.action === "asset-event") {
    const asset = scopedAsset(state, input.assetId);
    const note = plainText(input.note, 250);
    const event = input.eventKind;
    if (!asset || asset.status !== "active" || !note || !canRecordSandbox(state.role, "equipment"))
      return null;
    if (
      event !== "check" &&
      event !== "maintenance" &&
      event !== "calibration" &&
      event !== "repair" &&
      event !== "retired"
    )
      return null;
    if (event === "retired" && !mayManageAssets(state)) return null;
    if (input.result !== "recorded" && input.result !== "review") return null;
    const scan = input.scanId
      ? state.records.find(
          (record) =>
            record.id === input.scanId &&
            record.eventKind === "scan" &&
            record.assetId === asset.id &&
            sameSite(state, record) &&
            record.actor === state.role,
        )
      : undefined;
    if (input.scanId && !scan) return null;
    const next =
      event === "retired"
        ? {
            ...state,
            assets: assetsFor(state).map((item) =>
              item.id === asset.id ? { ...item, status: "retired" as const } : item,
            ),
          }
        : state;
    return appendAssetEvent(
      next,
      asset,
      event,
      event + " · " + asset.code,
      note,
      input,
      input.result,
      scan,
    );
  }
  if (input.action === "assess-practice") {
    if (!mayAssessPractice(state.role) || state.records.length >= 180) return null;
    const source = practiceCandidates(state).find((item) => item.id === input.id);
    const note = plainText(input.note, 250);
    const outcome = input.outcome;
    if (!source || !note || (outcome !== "demonstrated" && outcome !== "repeat")) return null;
    if (source.actor !== "staff" && source.actor !== "chef") return null;
    if (outcome === "demonstrated" && openCases(state).some((item) => item.id === source.id)) {
      return null;
    }
    const assessment: Evidence = {
      id: crypto.randomUUID(),
      business: state.business,
      site: state.site,
      module: "training",
      title: "Assessment: " + source.title.slice(0, 88),
      result: "recorded",
      note,
      actor: state.role,
      created: new Date().toISOString(),
      sourceId: source.id,
      assessmentOutcome: outcome,
      learnerRole: source.actor,
      exercise: false,
    };
    return { ...state, records: [...state.records, assessment] };
  }
  if (input.action === "review-evidence") {
    const record = state.records.find((item) => item.id === input.id && sameSite(state, item));
    if (!record || canRecordSandbox(state.role, record.module)) return null;
    if (!visibleSandboxModules(state.role).some((item) => item.id === record.module)) return null;
    const reviews = state.reviews ?? [];
    if (
      reviews.some(
        (item) =>
          item.business === state.business &&
          item.site === state.site &&
          item.role === state.role &&
          item.module === record.module,
      )
    )
      return state;
    if (reviews.length >= 250) return null;
    return {
      ...state,
      reviews: [
        ...reviews,
        { business: state.business, site: state.site, role: state.role, module: record.module },
      ],
    };
  }
  if (input.action === "resolve") {
    const source = openCases(state).find((item) => item.id === input.id);
    const note = plainText(input.note, 250);
    if (!source || !note || !canCloseIssue(state.role) || state.records.length >= 180) return null;
    const closure: Evidence = {
      id: crypto.randomUUID(),
      business: state.business,
      site: state.site,
      module: "actions",
      title: "Resolved: " + source.title.slice(0, 90),
      result: "resolved",
      note,
      actor: state.role,
      created: new Date().toISOString(),
      sourceId: source.id,
      ...(source.assetId ? { assetId: source.assetId } : {}),
      ...(source.batch ? { batch: source.batch, quantity: source.quantity } : {}),
      exercise: true,
    };
    return { ...state, records: [...state.records, closure] };
  }
  if (input.action !== "record" || state.records.length >= 179) return null;
  const module = sandboxModules.find((item) => item.id === input.module);
  const title = plainText(input.title, 100);
  const note = plainText(input.note, 250);
  const requestedResult = input.result;
  if (!module || !title || !note || !canRecordSandbox(state.role, module.id)) return null;
  if (module.id === "actions") return null;
  if (requestedResult !== "recorded" && requestedResult !== "review") return null;
  if (module.id === "traceability" || module.id === "recalls") {
    const source = acceptedTraceSources(state).find((item) => item.id === input.sourceId);
    if (!source) return null;
    const recall = module.id === "recalls";
    if (recall ? !source.traceId || source.recalled : source.traceId) return null;
    const evidence: Evidence = {
      id: crypto.randomUUID(),
      business: state.business,
      site: state.site,
      module: module.id,
      title: (recall ? "Mock recall: " : "Traced: ") + source.title.slice(0, 85),
      result: recall ? "review" : "recorded",
      note,
      actor: state.role,
      created: new Date().toISOString(),
      sourceId: recall ? source.traceId! : source.id,
      batch: source.batch,
      quantity: source.quantity,
      exercise: true,
    };
    return { ...state, records: [...state.records, evidence] };
  }
  if (module.id === "allergens" || module.id === "labels") {
    const source = recipeReviewChoices(state, module.id).find((item) => item.id === input.sourceId);
    if (!source) return null;
    const evidence: Evidence = {
      id: crypto.randomUUID(),
      business: state.business,
      site: state.site,
      module: module.id,
      title:
        (module.id === "allergens" ? "Allergen review: " : "Label review: ") +
        source.title.slice(0, 80),
      result: requestedResult,
      note,
      actor: state.role,
      created: new Date().toISOString(),
      sourceId: source.id,
      exercise: true,
    };
    return { ...state, records: [...state.records, evidence] };
  }
  let result: "recorded" | "review" = requestedResult;
  let temperatureC: number | undefined;
  let batch: string | undefined;
  let quantity: number | undefined;
  if (module.id === "temperature") {
    if (
      typeof input.temperatureC !== "number" ||
      !Number.isFinite(input.temperatureC) ||
      input.temperatureC < -50 ||
      input.temperatureC > 100
    )
      return null;
    temperatureC = Math.round(input.temperatureC * 10) / 10;
    // A fictional fridge target for this exercise, not a statutory limit.
    if (temperatureC > 5) result = "review";
  }
  if (module.id === "goods-in" || module.id === "stock") {
    const reference = plainText(input.batch, 40);
    if (
      !reference ||
      typeof input.quantity !== "number" ||
      !Number.isFinite(input.quantity) ||
      input.quantity <= 0 ||
      input.quantity > 10000
    )
      return null;
    batch = reference;
    quantity = Math.round(input.quantity * 100) / 100;
    if (quantity <= 0) return null;
  }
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
    exercise: true,
    ...(temperatureC !== undefined ? { temperatureC } : {}),
    ...(batch !== undefined ? { batch, quantity } : {}),
  };
  const records = [...state.records, evidence];
  if (module.id === "goods-in" && result === "recorded") {
    records.push({
      ...evidence,
      id: crypto.randomUUID(),
      module: "stock",
      title: "Received: " + title.slice(0, 85),
      note: "Accepted fictional delivery. Linked stock receipt.",
      sourceId: evidence.id,
      exercise: false,
    });
  }
  return { ...state, records };
}

export function sandboxSnapshot(state: SandboxState) {
  const modules = visibleSandboxModules(state.role).map((item) => {
    const [lesson, explanation, example, next] = lessons[item.id];
    return {
      ...item,
      writable: canRecordSandbox(state.role, item.id),
      lesson,
      explanation,
      example,
      next,
      completed:
        state.records.some(
          (record) =>
            sameSite(state, record) &&
            record.module === item.id &&
            record.actor === state.role &&
            record.exercise === true,
        ) ||
        (state.reviews ?? []).some(
          (review) =>
            review.business === state.business &&
            review.site === state.site &&
            review.role === state.role &&
            review.module === item.id,
        ),
    };
  });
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
    assets: mayViewAssets(state)
      ? assetsFor(state).filter(
          (asset) => asset.business === state.business && asset.site === state.site,
        )
      : [],
    canManageAssets: mayManageAssets(state),
    recipeSources: {
      allergens: recipeReviewChoices(state, "allergens"),
      labels: recipeReviewChoices(state, "labels"),
    },
    canAssessPractice: mayAssessPractice(state.role),
    assessmentCandidates: mayAssessPractice(state.role) ? practiceCandidates(state) : [],
    traceSources: canRecordSandbox(state.role, "traceability") ? acceptedTraceSources(state) : [],
    openIssues: openCases(state).filter(
      (record) =>
        modules.some((item) => item.id === record.module) ||
        modules.some((item) => item.id === "actions"),
    ),
    canResolve: canCloseIssue(state.role),
    roles: sandboxRoles,
  };
}
