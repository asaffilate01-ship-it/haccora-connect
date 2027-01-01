const canonical =
  /^https:\/\/dulciscakes\.com\/api\/public\/webhooks\/haccora-test\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export function dulcisMode(value: string) {
  const hostname = new URL(value).hostname.toLowerCase().replace(/\.$/, "");
  if (
    hostname !== "dulciscakes.com" && !hostname.endsWith(".dulciscakes.com")
  ) return "other";
  return canonical.test(value) ? "test" : "blocked";
}
export function subscriptionsFor(url: string, requested: string[]) {
  const mode = dulcisMode(url);
  if (mode === "blocked" || !requested.length) {
    throw Error("Invalid subscription");
  }
  if (mode === "test") {
    if (requested.length !== 1 || requested[0] !== "integration.test") {
      throw Error("Only signed tests allowed");
    }
  } else if (requested.includes("integration.test")) {
    throw Error("Use an operational subscription");
  }
  return requested;
}
export function allowDelivery(
  url: string,
  event: string,
  id: string,
  body: unknown,
) {
  const mode = dulcisMode(url);
  if (mode === "other") return true;
  if (
    mode !== "test" || event !== "integration.test" || !body ||
    typeof body !== "object" || Array.isArray(body)
  ) return false;
  const r = body as Record<string, unknown>;
  return Object.keys(r).sort().join(",") === "id,occurred_at,type" &&
    r.id === id && r.type === event && typeof r.occurred_at === "string" &&
    Number.isFinite(Date.parse(r.occurred_at)) &&
    new Date(r.occurred_at).toISOString() === r.occurred_at;
}
