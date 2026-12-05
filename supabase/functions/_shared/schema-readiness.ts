/** Check the actual Data API shape without fetching customer evidence or
 * invoking mutating RPCs. A successful probe does not prove RLS or workflows.
 */
export const schemaRequirements = [
  ["franchise-network", "franchise_links", "id,headquarters_id,franchisee_id"],
  ["stock-ledger", "stock_movements", "id,balance_before,balance_after"],
  ["goods-in-stock", "goods_in_logs", "id,stock_posting_eligible"],
  ["purchase-receipts", "purchase_order_receipt_links", "id,receipt_id"],
  ["food-hygiene", "food_hygiene_qualifications", "id"],
  ["safe-method-reviews", "site_safe_method_review_events", "id"],
  ["ingredient-review", "ingredient_change_requests", "id"],
  ["traceability", "traceability_batches", "id"],
  ["recall-history", "recall_status_events", "id"],
  ["corrective-actions", "corrective_action_events", "id"],
  ["ai-evidence", "omniqora_ai_runs", "id"],
  ["dishbee-runtime", "dishbee_runtime_events", "id"],
  ["dishbee-traceability", "dishbee_trace_orders", "id"],
  ["training-media", "training_sandbox_media", "id,session_digest"],
] as const;

type Probe = (table: string, columns: string) => Promise<boolean>;

export async function evaluateSchemaReadiness(probe: Probe) {
  const items = await Promise.all(
    schemaRequirements.map(async ([key, table, columns]) => {
      let available = false;
      try {
        available = (await probe(table, columns)) === true;
      } catch {
        // Provider messages can contain private configuration. Return status only.
      }
      return { key, available };
    }),
  );
  const availableCount = items.filter((item) => item.available).length;
  return {
    ready: availableCount === items.length,
    availableCount,
    totalCount: items.length,
    items,
  };
}
