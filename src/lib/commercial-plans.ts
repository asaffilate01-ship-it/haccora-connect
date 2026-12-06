/** Display catalogue and currently authorised checkout amounts. Standard rates
 * and franchise licensing remain pending a separate provider/entitlement release.
 * Never reprice an existing contract from this presentation catalogue.
 */
export const COMMERCIAL_PLANS = [
  {
    code: "solo",
    name: "Essentials",
    pricePence: 999,
    standardPence: 999,
    checkout: true,
    featured: false,
    seats: "Up to 7 staff",
    sites: "1 premises",
    blurb: "Core food-safety records for independent businesses.",
    features: [
      "Daily checks, temperatures and cleaning",
      "HACCP and allergen records",
      "Inspection-ready evidence",
    ],
  },
  {
    code: "complete",
    name: "Complete",
    pricePence: 2499,
    standardPence: 2999,
    checkout: true,
    featured: true,
    seats: "Up to 1,000 staff",
    sites: "1 premises",
    blurb: "Expanded operational tools for a busy kitchen.",
    features: [
      "All Essentials features",
      "Equipment, training and labels",
      "Purchasing, stock and reporting",
    ],
  },
  {
    code: "group",
    name: "Group",
    pricePence: 5999,
    standardPence: 7999,
    checkout: true,
    featured: false,
    seats: "Up to 5,000 staff",
    sites: "Up to 3 premises",
    blurb: "Manage several locations from one workspace.",
    features: ["Complete package", "Group oversight and alerts", "Scoped inspection access"],
  },
  {
    code: "franchise",
    name: "Franchise",
    pricePence: 14999,
    standardPence: 14999,
    checkout: false,
    featured: false,
    seats: "Staff allowance by agreement",
    sites: "5 operational premises included",
    blurb: "Planned network package, subject to activation.",
    features: [
      "Separate franchise businesses",
      "Non-operating HQ excluded from allowance",
      "Extra premises £24.99/month",
    ],
  },
  {
    code: "enterprise",
    name: "Enterprise",
    pricePence: null,
    standardPence: null,
    checkout: false,
    featured: false,
    seats: "By agreement",
    sites: "Custom network",
    blurb: "Larger networks and bespoke commercial terms.",
    features: [
      "Negotiated capacity and support",
      "Integration and governance requirements",
      "Volume quotation for 20+ premises",
    ],
  },
] as const;

export const CHECKOUT_PLANS = COMMERCIAL_PLANS.filter((plan) => plan.checkout);

export function formatPlanPrice(pence: number | null) {
  return pence === null
    ? "Bespoke"
    : new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}

export function commercialPlanName(code: string) {
  const canonical = code === "essential" || code === "essentials" ? "solo" : code;
  return (
    COMMERCIAL_PLANS.find((plan) => plan.code === canonical)?.name ??
    (code === "trial" ? "Trial" : code)
  );
}

export function hasPlannedStandardRate(plan: (typeof COMMERCIAL_PLANS)[number]) {
  return plan.pricePence !== null && plan.standardPence !== plan.pricePence;
}
