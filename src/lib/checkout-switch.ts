type Existing = {
  id: string;
  customer: unknown;
  mode: unknown;
  ui_mode?: unknown;
  status: unknown;
  payment_status: unknown;
  client_reference_id: unknown;
  metadata: Record<string, string> | null;
  subscription: unknown;
  client_secret?: string | null;
};
export function checkoutDecision(session: Existing, org: string, customer: string, plan: string) {
  const old = session.metadata?.haccora_plan;
  if (
    !session.id.startsWith("cs_") ||
    session.customer !== customer ||
    session.mode !== "subscription" ||
    !["embedded", "embedded_page"].includes(String(session.ui_mode)) ||
    session.status !== "open" ||
    session.payment_status !== "unpaid" ||
    session.subscription !== null ||
    session.client_reference_id !== org ||
    session.metadata?.organization_id !== org ||
    !old ||
    !["solo", "complete", "group"].includes(old) ||
    !session.client_secret
  )
    return "review";
  return old === plan ? "resume" : "replace";
}
// The prior session, including an expired one, defines the next generation.
// Competing plan clicks for a generation must use the same provider key.
export function checkoutKey(org: string, customer: string, previous?: string) {
  const key = ["haccora-v3", org, customer, previous ?? "initial"].join(":");
  if (!org || !customer || key.length > 255) throw Error("Invalid billing scope");
  return key;
}
