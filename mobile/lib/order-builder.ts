export type Entry = {
  description: string;
  quantity: string;
  unit: string;
  price: string;
};
export const emptyEntry = (): Entry => ({
  description: "",
  quantity: "",
  unit: "",
  price: "",
});
export function prepareOrder(supplier: string, entries: Entry[]) {
  const name = supplier.trim();
  if (!name || name.length > 160 || !entries.length || entries.length > 50) return null;
  const lines = [];
  let total = 0;
  for (const row of entries) {
    const description = row.description.trim(),
      unit = row.unit.trim(),
      quantity = row.quantity.trim(),
      price = row.price.trim();
    if (
      !description ||
      description.length > 120 ||
      !unit ||
      unit.length > 16 ||
      /[\r\n\t]/.test(description + unit) ||
      !/^(0|[1-9]\d{0,4})(\.\d{1,3})?$/.test(quantity) ||
      !/^(0|[1-9]\d{0,5})(\.\d{1,2})?$/.test(price)
    )
      return null;
    const pence = Math.round(Number(price) * 100),
      milli = Math.round(Number(quantity) * 1000);
    if (!milli || !pence) return null;
    const product = milli * pence;
    if (!Number.isSafeInteger(product)) return null;
    total += Math.floor((product + 500) / 1000);
    lines.push({ description, quantity, unit, pence });
  }
  return total > 0 && total <= 9999999999 ? { supplier: name, lines, total } : null;
}
export function purchaseArgs(
  org: string,
  site: string,
  actor: string,
  request: string,
  order: NonNullable<ReturnType<typeof prepareOrder>>,
) {
  return {
    p_org: org,
    p_site: site,
    p_actor: actor,
    p_request: request,
    p_supplier: order.supplier,
    p_lines: order.lines,
  };
}
export function confirmedOrder(
  data: unknown,
  args: ReturnType<typeof purchaseArgs>,
  total: number,
) {
  if (!data || typeof data !== "object") return false;
  const v = data as Record<string, unknown>;
  return (
    v.request === args.p_request &&
    v.org === args.p_org &&
    v.site === args.p_site &&
    v.actor === args.p_actor &&
    v.number === "PO-" + args.p_request &&
    v.count === args.p_lines.length &&
    v.pence === total &&
    typeof v.order === "string" &&
    !!v.order
  );
}
export function mayOrder(role: string | null, permissions: readonly string[]) {
  return (
    ((role === "owner" || role === "manager") &&
      (permissions.includes("purchasing.approvePO") ||
        permissions.includes("purchasing.receive"))) ||
    (role === "chef" && permissions.includes("purchasing.receive"))
  );
}
