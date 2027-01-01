export const registers = {
  recalls: { title: "Recalls", roles: ["owner", "manager", "chef"] },
  lots: { title: "Batch lookup", roles: ["owner", "manager", "chef"] },
  calibration: { title: "Calibration", roles: ["owner", "manager", "chef", "staff"] },
  attendance: { title: "My shifts", roles: ["owner", "manager", "staff"] },
  partners: { title: "Connections", roles: ["owner", "manager"] },
};
export type Register = keyof typeof registers;
export function availableRegisters(role: string) {
  return (Object.keys(registers) as Register[]).filter((k) => registers[k].roles.includes(role));
}
export function partnerSummary(data: unknown, history: unknown, org: string, user: string) {
  const x = data as { ok: boolean; connected: boolean; countryCode: string; mode: string };
  const h = history as {
    ok: boolean;
    organizationId: string;
    requestedBy: string;
    unresolvedCount: number;
    scope: string;
  };
  if (
    x?.ok !== true ||
    x.countryCode !== "GB" ||
    typeof x.connected !== "boolean" ||
    (x.connected && !["standalone", "dishbee-addon"].includes(x.mode))
  )
    throw Error("Unavailable");
  if (!x.connected) return "No active connection";
  if (
    h?.ok !== true ||
    h.organizationId !== org ||
    h.requestedBy !== user ||
    h.scope !== "actor_visible_organization" ||
    !Number.isSafeInteger(h.unresolvedCount) ||
    h.unresolvedCount < 0
  )
    throw Error("Unavailable");
  return (
    "Connected · " + h.unresolvedCount + " unresolved reviews for your account across this business"
  );
}
