export const BILLING_PRICES = {
  haccora_food_cart_monthly: { plan: "solo", pence: 999 },
  haccora_complete_monthly: { plan: "complete", pence: 2499 },
  haccora_group_monthly: { plan: "group", pence: 5999 },
} as const;

export function billingOwnerScope(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return typeof row.organization_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.organization_id) &&
    row.role === "owner" &&
    row.membership_status === "active" &&
    ["active", "frozen"].includes(String(row.service_status))
    ? row.organization_id
    : null;
}

export function stripeCustomerMatches(value: unknown, organizationId: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const metadata = row.metadata as Record<string, unknown> | undefined;
  return (
    row.deleted !== true &&
    typeof row.id === "string" &&
    /^cus_[A-Za-z0-9]+$/.test(row.id) &&
    metadata?.organization_id === organizationId
  );
}

export function stripePriceMatches(value: unknown, lookupKey: keyof typeof BILLING_PRICES) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const price = value as Record<string, unknown>;
  const recurring = price.recurring as Record<string, unknown> | null | undefined;
  return (
    price.active === true &&
    price.lookup_key === lookupKey &&
    price.currency === "gbp" &&
    price.unit_amount === BILLING_PRICES[lookupKey].pence &&
    price.type === "recurring" &&
    recurring?.interval === "month" &&
    recurring.interval_count === 1 &&
    recurring.usage_type === "licensed"
  );
}

/** Existing contractual amounts must never be replaced by an unreviewed checkout. */
export function approvedCheckoutPrice(
  subscription: {
    plan?: string;
    status?: string;
    contract_mrr_pence?: number | null;
  },
  lookupKey: keyof typeof BILLING_PRICES,
) {
  const contract = subscription.contract_mrr_pence;
  const target = BILLING_PRICES[lookupKey];
  if (contract === null) return true;
  if (contract === 0 && subscription.status === "trialing") return true;
  return contract === target.pence && subscription.plan === target.plan;
}
