import type { NavKey } from "./auth";

export type RoutinePhase = "open" | "service" | "close";
export type RoutineStep = {
  id: string;
  phase: RoutinePhase;
  label: string;
  guidance: string;
  to?: string;
  nav?: NavKey;
};

// Review prompts are not a universal HACCP plan. Review against approved site procedures.
export const routineSteps: RoutineStep[] = [
  {
    id: "equipment",
    phase: "open",
    label: "Refrigeration and equipment",
    guidance: "Check the actual fridge, freezer and equipment readings and faults.",
    to: "/app/temperature",
    nav: "temperature",
  },
  {
    id: "probe",
    phase: "open",
    label: "Probe and calibration",
    guidance:
      "Check that the probe is suitable, working, clean and within its calibration schedule.",
    to: "/app/calibration",
    nav: "calibration",
  },
  {
    id: "staff",
    phase: "open",
    label: "Staff fitness and hygiene",
    guidance: "Confirm fit-to-work, clean clothing, hygiene instruction and suitable supervision.",
  },
  {
    id: "handwash",
    phase: "open",
    label: "Handwashing facilities",
    guidance: "Check hot water, soap, drying facilities and cleaning supplies.",
  },
  {
    id: "clean",
    phase: "open",
    label: "Clean preparation areas",
    guidance: "Review completed cleaning tasks and any outstanding exceptions.",
    to: "/app/cleaning",
    nav: "cleaning",
  },
  {
    id: "pests",
    phase: "open",
    label: "Pest and premises check",
    guidance: "Check for pest activity, contamination and damage; report any issue.",
    to: "/app/pest",
    nav: "pest",
  },
  {
    id: "allergens",
    phase: "open",
    label: "Allergen information",
    guidance: "Check today's ingredients, substitutions and information for all food on sale.",
    to: "/app/menu",
    nav: "menu",
  },
  {
    id: "delivery",
    phase: "service",
    label: "Deliveries and traceability",
    guidance: "Review accepted goods, temperatures, suppliers and lot records where applicable.",
    to: "/app/goodsin",
    nav: "goodsin",
  },
  {
    id: "food",
    phase: "service",
    label: "Food temperature controls",
    guidance:
      "Review cooking, reheating, cooling and holding evidence against the approved method.",
    to: "/app/temperature",
    nav: "temperature",
  },
  {
    id: "separation",
    phase: "service",
    label: "Cross-contamination controls",
    guidance: "Review raw and ready-to-eat separation, utensils and allergen controls.",
  },
  {
    id: "clean-service",
    phase: "service",
    label: "Cleaning during service",
    guidance: "Review required cleaning and chemical contact times.",
    to: "/app/cleaning",
    nav: "cleaning",
  },
  {
    id: "deviations",
    phase: "service",
    label: "Deviations and corrective actions",
    guidance: "Review exceptions and outstanding corrective actions; escalate unresolved risks.",
    to: "/app/control-centre",
    nav: "control",
  },
  {
    id: "storage",
    phase: "close",
    label: "Food storage and date labels",
    guidance: "Check covered food, cooling, correct storage and use-by labels.",
    to: "/app/expiry",
    nav: "expiry",
  },
  {
    id: "waste",
    phase: "close",
    label: "Waste and use-by disposal",
    guidance: "Review expired food disposal, waste removal and clean bins.",
    to: "/app/waste",
    nav: "waste",
  },
  {
    id: "washing",
    phase: "close",
    label: "Washing, surfaces and floors",
    guidance: "Check washing up, disinfection, floors and cleaning equipment.",
    to: "/app/cleaning",
    nav: "cleaning",
  },
  {
    id: "cold-close",
    phase: "close",
    label: "Closing equipment temperatures",
    guidance: "Review refrigeration readings and any corrective actions.",
    to: "/app/temperature",
    nav: "temperature",
  },
  {
    id: "diary",
    phase: "close",
    label: "Daily diary and handover",
    guidance: "Record unusual events and corrective actions, and arrange manager review.",
    to: "/app/diary",
    nav: "checks",
  },
];

export const routineTitle = (step: RoutineStep) => `routine:v2:${step.phase}:${step.id}`;
export const routineKey = (locationId: string, day: string, step: RoutineStep) =>
  `routine-v2:${locationId}:${day}:${step.id}`;

export const ROUTINE_REVIEW_FIELDS =
  "id,title,note,completed_at,organization_id,location_id,kind,status,idempotency_key,user_id";

export type SavedRoutineReview = {
  id: string;
  title: string;
  note: string;
  completed_at: string;
  organization_id: string;
  location_id: string;
  kind: "routine";
  status: "completed";
  idempotency_key: string;
  user_id: string;
};

/** A recorded review is evidence of an attestation, not a passed food-safety check. */
export function validateRoutineReviews(
  rows: unknown,
  count: number | null,
  scope: { organizationId: string; locationId: string; day: string; start: string; end: string },
): SavedRoutineReview[] {
  if (!Array.isArray(rows) || rows.length !== count || rows.length > routineSteps.length) {
    throw new Error("Incomplete routine evidence");
  }
  const titles = new Map(routineSteps.map((step) => [routineTitle(step), step]));
  const seen = new Set<string>();
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object") throw new Error("Invalid routine evidence");
    const step = titles.get(row.title);
    const time = typeof row.completed_at === "string" ? Date.parse(row.completed_at) : NaN;
    if (
      !step ||
      typeof row.id !== "string" ||
      !row.id ||
      ids.has(row.id) ||
      seen.has(row.title) ||
      row.organization_id !== scope.organizationId ||
      row.location_id !== scope.locationId ||
      row.kind !== "routine" ||
      row.status !== "completed" ||
      row.idempotency_key !== routineKey(scope.locationId, scope.day, step) ||
      typeof row.user_id !== "string" ||
      !row.user_id ||
      typeof row.note !== "string" ||
      row.note.trim().length < 12 ||
      row.note.length > 2000 ||
      !Number.isFinite(time) ||
      time < Date.parse(scope.start) ||
      time >= Date.parse(scope.end)
    ) {
      throw new Error("Unverified routine evidence");
    }
    seen.add(row.title);
    ids.add(row.id);
  }
  return rows as SavedRoutineReview[];
}
