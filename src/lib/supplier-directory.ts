export type SupplierFilter = "all" | "pending" | "needs-review";

export type SupplierCertificateState = "missing" | "invalid" | "expired" | "expiring" | "later";

type SupplierEvidence = {
  name: string;
  category: string | null;
  contact: string | null;
  email: string | null;
  status: string;
  cert_expires_on: string | null;
};

function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** Compare date-only records in the UK operational calendar, not the device clock's day. */
export function supplierCertificateState(
  expiry: string | null,
  today: string,
  horizon: string,
): SupplierCertificateState {
  if (!validDate(today) || !validDate(horizon) || horizon < today) return "invalid";
  if (!expiry) return "missing";
  if (!validDate(expiry)) return "invalid";
  if (expiry < today) return "expired";
  return expiry <= horizon ? "expiring" : "later";
}

export function matchesSupplier(
  row: SupplierEvidence,
  query: string,
  filter: SupplierFilter,
  today: string,
  horizon: string,
): boolean {
  const text = [row.name, row.category, row.contact, row.email]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.every((term) => text.includes(term))) return false;
  if (filter === "pending") return row.status === "pending";
  if (filter === "needs-review") {
    return supplierCertificateState(row.cert_expires_on, today, horizon) !== "later";
  }
  return true;
}
