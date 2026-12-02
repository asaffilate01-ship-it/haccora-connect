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
