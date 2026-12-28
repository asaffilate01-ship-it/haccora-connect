export const documentKinds = ["acknowledgement", "substitution", "invoice", "credit"] as const;
type Entry = { kind: string; reference: string; pence: number; at: string };
type Statement = {
  order: string;
  site: string;
  org: string;
  actor: string;
  invoices: number;
  credits: number;
  variance: number | null;
  documents: Entry[];
};
export function documentValue(kind: string, ref: string, amount: string) {
  if (!documentKinds.some((k) => k === kind) || !/^[A-Za-z0-9][A-Za-z0-9./_-]{0,99}$/.test(ref))
    return null;
  if (kind === "invoice" || kind === "credit") {
    if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(amount)) return null;
    return Math.round(Number(amount) * 100) || null;
  }
  return amount === "" ? 0 : null;
}
export function verifyStatement(
  input: unknown,
  org: string,
  site: string,
  actor: string,
  order: string,
  gbp: number,
) {
  const v = input as Statement;
  if (
    !v ||
    v.org !== org ||
    v.site !== site ||
    v.actor !== actor ||
    v.order !== order ||
    !Array.isArray(v.documents)
  )
    throw Error("Wrong order");
  let invoices = 0,
    credits = 0;
  const unique = new Set<string>();
  for (const d of v.documents) {
    if (
      !d ||
      !Number.isSafeInteger(d.pence) ||
      typeof d.reference !== "string" ||
      documentValue(d.kind, d.reference, d.pence ? (d.pence / 100).toFixed(2) : "") !== d.pence ||
      !Number.isFinite(Date.parse(d.at))
    )
      throw Error("Invalid document");
    const key = d.kind + ":" + d.reference.toLowerCase();
    if (unique.has(key)) throw Error("Duplicate document");
    unique.add(key);
    if (d.kind === "invoice") invoices += d.pence;
    if (d.kind === "credit") credits += d.pence;
  }
  if (
    !Number.isSafeInteger(invoices) ||
    !Number.isSafeInteger(credits) ||
    credits > invoices ||
    v.invoices !== invoices ||
    v.credits !== credits ||
    v.variance !== (invoices ? invoices - credits - Math.round(gbp * 100) : null)
  )
    throw Error("Unverified total");
  return v;
}
export function pounds(pence: number) {
  return (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
}
