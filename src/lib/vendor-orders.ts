export type OrderUpdate = "accepted" | "in_transit" | "issue";
export type VendorOrder = {
  id: string;
  number: string;
  customer: string;
  site: string;
  supplier: string;
  state: "sent" | "partial" | "received";
  due: string | null;
  total: number;
  lines: { name: string; qty: number; unit: string }[];
  updates: { event: OrderUpdate; detail: string; at: string }[];
};
export const labels = { accepted: "Accepted", in_transit: "In transit", issue: "Issue reported" };
export function choices(order: VendorOrder): OrderUpdate[] {
  const seen = new Set(order.updates.map((u) => u.event));
  if (order.state === "received" || seen.has("issue")) return [];
  if (seen.has("in_transit")) return ["issue"];
  return seen.has("accepted") ? ["in_transit", "issue"] : ["accepted", "issue"];
}
export const actions = {
  accepted: "Accept order",
  in_transit: "Mark in transit",
  issue: "Report issue",
};
export function unpack(data: unknown): VendorOrder[] {
  if (
    !Array.isArray(data) ||
    data.some(
      (o) =>
        !o ||
        typeof o.id !== "string" ||
        typeof o.number !== "string" ||
        typeof o.site !== "string" ||
        typeof o.customer !== "string" ||
        typeof o.supplier !== "string" ||
        !["sent", "partial", "received"].includes(o.state) ||
        !Number.isFinite(o.total) ||
        !Array.isArray(o.lines) ||
        !o.lines.length ||
        o.lines.some(
          (l: VendorOrder["lines"][number]) =>
            !l ||
            typeof l.name !== "string" ||
            typeof l.unit !== "string" ||
            !Number.isFinite(l.qty),
        ) ||
        !Array.isArray(o.updates) ||
        o.updates.some(
          (u: VendorOrder["updates"][number]) =>
            !u ||
            !Object.prototype.hasOwnProperty.call(labels, u.event) ||
            typeof u.detail !== "string" ||
            typeof u.at !== "string",
        ),
    )
  )
    throw Error("Order verification failed");
  return data;
}
