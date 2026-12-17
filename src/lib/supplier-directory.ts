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

export type SupplierDirectoryRow = SupplierEvidence & {
  id: string;
  organization_id: string;
  created_by: string;
  location_id: string | null;
  phone: string | null;
  note: string | null;
};

export const SUPPLIER_DIRECTORY_FIELDS =
  "id,organization_id,location_id,created_by,name,category,contact,email,phone,status,cert_expires_on,note";

export function confirmSupplierDirectoryRow(
  value: unknown,
  organizationId: string,
): SupplierDirectoryRow {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid supplier");
  const row = value as Record<string, unknown>;
  if (
    !organizationId ||
    row.organization_id !== organizationId ||
    !["id", "created_by", "name", "status"].every(
      (key) => typeof row[key] === "string" && (row[key] as string).trim(),
    ) ||
    !["location_id", "category", "contact", "email", "phone", "cert_expires_on", "note"].every(
      (key) => row[key] === null || typeof row[key] === "string",
    )
  ) {
    throw new Error("Supplier identity or scope not confirmed");
  }
  return value as SupplierDirectoryRow;
}

export function supplierReviewOrder(rows: SupplierDirectoryRow[], today: string, horizon: string) {
  const priority: Record<SupplierCertificateState, number> = {
    expired: 0,
    invalid: 1,
    missing: 2,
    expiring: 3,
    later: 4,
  };
  return [...rows].sort((a, b) => {
    const left = priority[supplierCertificateState(a.cert_expires_on, today, horizon)];
    const right = priority[supplierCertificateState(b.cert_expires_on, today, horizon)];
    return (
      left - right ||
      Number(b.status === "pending") - Number(a.status === "pending") ||
      a.name.localeCompare(b.name, "en-GB") ||
      a.id.localeCompare(b.id)
    );
  });
}

export function supplierReviewSummary(
  rows: SupplierDirectoryRow[],
  today: string,
  horizon: string,
) {
  return {
    visible: rows.length,
    pending: rows.filter((row) => row.status === "pending").length,
    certificateReview: rows.filter(
      (row) => supplierCertificateState(row.cert_expires_on, today, horizon) !== "later",
    ).length,
  };
}

/** No personal contacts, notes, approval assertions, or executable spreadsheet formulas. */
export function supplierReviewCsv(
  rows: SupplierDirectoryRow[],
  organizationId: string,
  today: string,
  horizon: string,
) {
  const cell = (value: string) => {
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const headers = [
    "Supplier reference",
    "Name",
    "Category",
    "Recorded status",
    "Recorded expiry",
    "Certificate review",
    "UK review date",
  ];
  return (
    [
      headers,
      ...rows.map((value) => {
        const row = confirmSupplierDirectoryRow(value, organizationId);
        return [
          row.id,
          row.name,
          row.category ?? "",
          row.status,
          row.cert_expires_on ?? "",
          supplierCertificateState(row.cert_expires_on, today, horizon),
          today,
        ];
      }),
    ]
      .map((columns) => columns.map(cell).join(","))
      .join("\r\n") + "\r\n"
  );
}

export function supplierRequestDraft(row: SupplierDirectoryRow) {
  return [
    "Supplier evidence request — draft for manual review",
    "Please provide the current documents applicable to the products and services you supply:",
    "• Product specifications and ingredient/allergen declarations, including version and effective date.",
    "• Appropriate food-safety certification or other relevant assurance evidence, including expiry where applicable.",
    "• Batch/lot traceability and delivery documentation; recall/withdrawal contact and notification process.",
    "• Any changed specification, ingredient, allergen, packaging or certification details before supply.",
    "Please use your agreed secure delivery channel. Do not include unrelated personal or payment information.",
    "Supplier reference: " + row.id,
    "This request is not an approval or certification. Nothing has been sent automatically.",
  ].join("\n");
}
