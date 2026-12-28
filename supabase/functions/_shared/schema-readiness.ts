/** Check the actual Data API shape without fetching customer evidence or
 * invoking mutating RPCs. A successful probe does not prove RLS or workflows.
 */
export const schemaRequirements = [
  ["franchise-network", "franchise_links", "id,headquarters_id,franchisee_id"],
  [
    "franchise-invitations",
    "franchise_invites",
    "id,headquarters_id,expires_at",
  ],
  ["stock-ledger", "stock_movements", "id,balance_before,balance_after"],
  ["goods-in-stock", "goods_in_logs", "id,stock_posting_eligible"],
  [
    "purchase-drafts",
    "purchase_draft_requests",
    "request_id,order_id,supplier_id",
  ],
  [
    "purchase-lines",
    "purchase_order_lines",
    "id,organization_id,purchase_order_id,quantity,unit_price_eur",
  ],
  [
    "supplier-evidence",
    "supplier_order_evidence",
    "id,organization_id,location_id,supplier_id,order_id,kind,pence",
  ],
  [
    "trial-tip-preferences",
    "trial_tip_preferences",
    "organization_id,user_id,enabled,changed_at",
  ],
  ["purchase-receipts", "purchase_order_receipt_links", "id,receipt_id"],
  [
    "food-hygiene",
    "food_hygiene_qualifications",
    "id,organization_id,qualification_level",
  ],
  ["cleaning-tasks", "cleaning_tasks", "id,organization_id,location_id"],
  [
    "cleaning-evidence",
    "cleaning_completions",
    "id,organization_id,location_id",
  ],
  [
    "safe-method-reviews",
    "site_safe_method_review_events",
    "id,organization_id,location_id",
  ],
  [
    "ingredient-review",
    "ingredient_change_requests",
    "id,ingredient_id,status",
  ],
  ["traceability", "traceability_batches", "id,organization_id,location_id"],
  [
    "traceability-sale-allocation",
    "traceability_sale_allocations",
    "id,batch_id,location_id",
  ],
  [
    "traceability-event-history",
    "traceability_batch_events",
    "id,batch_id,location_id",
  ],
  ["recall-history", "recall_status_events", "id,recall_id,next_status"],
  ["corrective-actions", "corrective_action_events", "id,action_id,event_type"],
  ["ai-evidence", "omniqora_ai_runs", "omniqora_run_id,organization_id,status"],
  [
    "ai-connection",
    "omniqora_connections",
    "organization_id,omniqora_tenant_id",
  ],
  [
    "ai-projection-inbox",
    "omniqora_projection_inbox",
    "id,organization_id,source_event_id",
  ],
  [
    "ai-entity-links",
    "omniqora_entity_links",
    "organization_id,entity_type,external_id",
  ],
  [
    "ai-location-links",
    "omniqora_location_links",
    "organization_id,omniqora_location_id,haccora_location_id",
  ],
  [
    "dishbee-runtime",
    "dishbee_runtime_events",
    "id,organization_id,connection_id",
  ],
  [
    "dishbee-connection",
    "dishbee_runtime_connections",
    "id,organization_id,status",
  ],
  [
    "dishbee-location-maps",
    "dishbee_runtime_locations",
    "connection_id,dishbee_location_id,haccora_location_id",
  ],
  [
    "dishbee-entity-maps",
    "dishbee_runtime_entity_maps",
    "connection_id,dishbee_entity_id,haccora_entity_id",
  ],
  [
    "dishbee-traceability",
    "dishbee_trace_orders",
    "id,organization_id,location_id",
  ],
  [
    "dishbee-order-lines",
    "dishbee_trace_order_lines",
    "id,order_id,location_id",
  ],
  [
    "dishbee-batch-links",
    "dishbee_trace_batch_links",
    "id,order_line_id,batch_id",
  ],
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
