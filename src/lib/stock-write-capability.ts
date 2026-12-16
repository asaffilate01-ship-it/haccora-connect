import type { StockScope } from "./stock-evidence";

type Probe = () => PromiseLike<{ data: unknown; error: unknown }>;

/**
 * The managed deployment may be older than the checked-in stock migration.
 * Require both its positive site permission RPC and its ledger projection.
 * This is a client-side readiness check, not a substitute for server-side RLS
 * or deployment acceptance (including the actual balance trigger).
 */
export async function confirmStockWriteCapability(
  scope: StockScope,
  access: Probe,
  ledger: Probe,
): Promise<boolean> {
  if (!scope.organizationId || !scope.locationId) return false;
  try {
    const permission = await access();
    if (permission.error !== null || permission.data !== true) return false;
    const result = await ledger();
    if (result.error !== null || !Array.isArray(result.data) || result.data.length > 1) {
      return false;
    }
    return result.data.every(
      (row) =>
        row &&
        row.organization_id === scope.organizationId &&
        row.location_id === scope.locationId &&
        Object.hasOwn(row, "balance_before") &&
        Object.hasOwn(row, "balance_after") &&
        Object.hasOwn(row, "unit_snapshot"),
    );
  } catch {
    return false;
  }
}
