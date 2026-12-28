type Kitchen = {
  id: string;
  name: string;
  checks: number;
  done: number;
  issues: number;
  orders: number;
};
type Comparison = { day: string; asOf: string; org: string; actor: string; sites: Kitchen[] };
export function comparison(value: unknown, org: string, actor: string): Comparison {
  const v = value as Comparison;
  if (
    !v ||
    !org ||
    !actor ||
    v.org !== org ||
    v.actor !== actor ||
    !Array.isArray(v.sites) ||
    typeof v.asOf !== "string" ||
    !Number.isFinite(Date.parse(v.asOf)) ||
    !/^\d{4}-\d\d-\d\d$/.test(v.day)
  )
    throw Error("Kitchen comparison unavailable");
  const ids = new Set<string>();
  for (const s of v.sites) {
    if (
      !s ||
      typeof s.name !== "string" ||
      !s.name.trim() ||
      typeof s.id !== "string" ||
      !s.id ||
      ids.has(s.id) ||
      ![s.checks, s.done, s.issues, s.orders].every((x) => Number.isSafeInteger(x) && x >= 0) ||
      s.done > s.checks
    )
      throw Error("Check the kitchen records");
    ids.add(s.id);
  }
  return v;
}
export function kitchenText(s: Kitchen) {
  return [
    s.checks ? s.done + " of " + s.checks + " checks completed" : "No checks recorded",
    s.issues + " open high severity incidents",
    s.orders + " open orders",
  ].join(" · ");
}
