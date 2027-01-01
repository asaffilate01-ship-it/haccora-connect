import type { DishbeeRuntime } from "./dishbee-connection";

export const PARTNER_PILOTS = [
  {
    id: "cafe1",
    name: "Café 1",
    purpose: "Physical kitchen and premises",
    checks: [
      "Verify a shared physical asset across brands",
      "Confirm opening, cleaning and temperature evidence",
      "Exclude customer, judicial and payment information",
    ],
  },
  {
    id: "dulcis",
    name: "Dulcis",
    purpose: "Supplier and bakery pilot",
    checks: [
      "Review approved supplier and product specification versions",
      "Verify actual ingredient and production lots",
      "Confirm dispatch and traceability without automatic allergen approval",
    ],
  },
  {
    id: "mealdeck",
    name: "MealDeck",
    purpose: "Multi-brand premises pilot",
    checks: [
      "Verify distinct physical premises and brand mapping",
      "Confirm shared equipment evidence without duplicates",
      "Reconcile actual order handover; do not infer ingredient consumption",
    ],
  },
  {
    id: "skillfinch",
    name: "SkillFinch",
    purpose: "Training evidence review",
    checks: [
      "Match the business and staff account to an authorised learner reference",
      "Verify course version, completion date, certificate issuer and expiry",
      "Check withdrawal and duplicate handling before a manager accepts evidence",
    ],
  },
  {
    id: "dishbee",
    name: "Dishbee",
    purpose: "Operational event exchange",
    checks: [
      "Confirm the exact sender tenant and premises mapping",
      "Verify authenticated event receipt and exact persisted record",
      "Test duplicate, wrong-tenant, paused and uncertain delivery handling",
    ],
  },
] as const;

export type PartnerId = (typeof PARTNER_PILOTS)[number]["id"];

export function pilotMappingEvidence(
  available: boolean,
  runtime: DishbeeRuntime | null,
  premisesId: string,
) {
  if (!available || !premisesId) return "Mapping status unavailable";
  if (!runtime) return "No configured Dishbee runtime reported";
  const mapping = runtime.locations.find((row) => row.haccoraLocationId === premisesId);
  if (!mapping) return "No mapping reported for selected premises";
  if (!mapping.active) return "Mapping inactive";
  if (runtime.status !== "live") return `Mapping reported · runtime ${runtime.status}`;
  if (runtime.lastError) return "Mapping reported · delivery issue";
  return "Active mapping reported · partner delivery not verified";
}

export function pilotReviewText(partnerId: PartnerId, premises: string, mappingEvidence: string) {
  const partner = PARTNER_PILOTS.find((item) => item.id === partnerId);
  if (!partner || !premises.trim()) throw new Error("Select a premises and partner");
  return [
    `Haccora integration review: ${partner.name}`,
    `Selected premises: ${premises}`,
    partnerId === "dishbee"
      ? `Dishbee mapping evidence: ${mappingEvidence}`
      : "Review only. No direct partner sync verified.",
    "Review worksheet only. No activation, customer data or credentials.",
    "",
    ...partner.checks.map((check) => `[ ] ${check}`),
    "[ ] Confirm scoped access, fixture event persistence and independent sender acknowledgement",
    "[ ] Confirm retry/replay and failure handling with authorised test evidence",
    "[ ] Record owner approval and separate activation decision",
  ].join("\n");
}
