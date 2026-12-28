export function evidenceScopes(value: unknown) {
  return Array.isArray(value)
    ? [...new Set(value.filter((s): s is string => typeof s === "string" && s.length > 0))].sort()
    : [];
}
export function inspectorDestination(path: string, scopes: readonly string[], site: string | null) {
  if (path === "/assets" || path.startsWith("/assets/"))
    return Boolean(site) && scopes.includes("equipment");
  if (path === "/documents") return scopes.includes("documents");
  return ["/inspection-readiness", "/more", "/settings", "/sync"].includes(path);
}
