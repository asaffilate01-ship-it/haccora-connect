-- Read-only production catalogue audit. Does not inspect business rows or secrets.
-- A present object is not proof that its implementation or provider is operational.
WITH requirements(feature, version, kind, object_name) AS (
  VALUES
    ('franchise-workspaces', '20261202220000', 'rls-table', 'public.franchise_invites'),
    ('franchise-workspaces', '20261202220000', 'rls-table', 'public.franchise_links'),
    ('franchise-workspaces', '20261202220000', 'function', 'public.get_my_workspace_choices()'),
    ('franchise-workspaces', '20261202220000', 'function', 'public.select_my_workspace(uuid,uuid)'),
    ('franchise-workspaces', '20261202220000', 'function', 'public.get_my_business_network()'),
    ('training-private-media', '20261205194452', 'rls-table', 'public.training_sandbox_media'),
    ('stock-ledger', '20261203151000', 'rls-table', 'public.stock_movements'),
    ('stock-ledger', '20261203151000', 'function', 'public.stock_site_access(uuid,uuid,boolean)'),
    ('stock-ledger', '20261203151000', 'function', 'public.capture_stock_balance_adjustment()'),
    ('goods-in-posting', '20261203224000', 'rls-table', 'public.goods_in_logs'),
    ('goods-in-posting', '20261203224000', 'function', 'public.post_goods_in_to_stock(uuid,uuid,numeric,timestamp with time zone,boolean)'),
    ('purchase-order-association', '20261204202000', 'rls-table', 'public.purchase_order_receipt_links'),
    ('purchase-order-association', '20261204202000', 'function', 'public.link_purchase_order_receipt(uuid,uuid,boolean)'),
    ('food-hygiene-register', '20261202221000', 'rls-table', 'public.food_hygiene_qualifications'),
    ('food-hygiene-register', '20261202221000', 'function', 'public.get_my_food_hygiene_register()'),
    ('food-hygiene-register', '20261202221000', 'function', 'public.revoke_food_hygiene_qualification(uuid,text)'),
    ('cleaning-site-boundary', '20261202233000', 'rls-table', 'public.cleaning_tasks'),
    ('cleaning-site-boundary', '20261202233000', 'rls-table', 'public.cleaning_completions'),
    ('cleaning-site-boundary', '20261202233000', 'function', 'public.cleaning_member_site_access(uuid,uuid,boolean)'),
    ('qualification-reminders', '20261202234000', 'function', 'public.queue_food_hygiene_reminders()'),
    ('ingredient-change-review', '20261015232000', 'rls-table', 'public.ingredient_change_requests'),
    ('ingredient-change-review', '20261015232000', 'function', 'public.review_ingredient_change(uuid,boolean,text)'),
    ('safe-method-review', '20261015223000', 'rls-table', 'public.site_safe_method_review_events'),
    ('safe-method-review', '20261015223000', 'function', 'public.capture_safe_method_review()'),
    ('batch-traceability', '20261016010000', 'rls-table', 'public.traceability_batches'),
    ('batch-traceability', '20261016010000', 'rls-table', 'public.traceability_sale_allocations'),
    ('batch-traceability', '20261016010000', 'rls-table', 'public.traceability_batch_events'),
    ('batch-traceability', '20261016010000', 'function', 'public.set_traceability_batch_hold(uuid,boolean,text,uuid)'),
    ('recall-history', '20261127193000', 'rls-table', 'public.recall_status_events'),
    ('recall-history', '20261127193000', 'function', 'public.transition_recall_status(uuid,text,text,text)'),
    ('corrective-action-transition', '20261201120000', 'rls-table', 'public.corrective_action_events'),
    ('corrective-action-transition', '20261201120000', 'function', 'public.transition_corrective_action(uuid,text,text,jsonb)'),
    ('omniqora-evidence', '20261004013000', 'rls-table', 'public.omniqora_connections'),
    ('omniqora-evidence', '20261004013000', 'rls-table', 'public.omniqora_projection_inbox'),
    ('omniqora-evidence', '20261004013000', 'rls-table', 'public.omniqora_entity_links'),
    ('omniqora-evidence', '20261004013000', 'rls-table', 'public.omniqora_ai_runs'),
    ('omniqora-locations', '20261005082000', 'rls-table', 'public.omniqora_location_links'),
    ('dishbee-runtime', '20261004071500', 'rls-table', 'public.dishbee_runtime_connections'),
    ('dishbee-runtime', '20261004071500', 'rls-table', 'public.dishbee_runtime_locations'),
    ('dishbee-runtime', '20261004071500', 'rls-table', 'public.dishbee_runtime_entity_maps'),
    ('dishbee-runtime', '20261004071500', 'rls-table', 'public.dishbee_runtime_events'),
    ('dishbee-runtime', '20261004071500', 'function', 'public.platform_configure_dishbee_runtime(uuid,uuid,text,uuid,jsonb,text)'),
    ('dishbee-owner-setup', '20261004200500', 'function', 'public.configure_my_dishbee_runtime(uuid,uuid,text,jsonb,text)'),
    ('dishbee-owner-setup', '20261004200500', 'function', 'public.get_my_dishbee_runtime(uuid)'),
    ('dishbee-batch-reconciliation', '20261016020000', 'rls-table', 'public.dishbee_trace_orders'),
    ('dishbee-batch-reconciliation', '20261016020000', 'rls-table', 'public.dishbee_trace_order_lines'),
    ('dishbee-batch-reconciliation', '20261016020000', 'rls-table', 'public.dishbee_trace_batch_links'),
    ('dishbee-batch-reconciliation', '20261016020000', 'function', 'public.link_dishbee_trace_batch(uuid,uuid,text)')
), checked AS (
  SELECT feature, version, kind, object_name,
    CASE kind
      WHEN 'rls-table' THEN EXISTS (
        SELECT 1 FROM pg_catalog.pg_class c
        WHERE c.oid = pg_catalog.to_regclass(object_name) AND c.relrowsecurity
      )
      WHEN 'function' THEN pg_catalog.to_regprocedure(object_name) IS NOT NULL
      ELSE false
    END AS present
  FROM requirements
)
SELECT feature, version, count(*) AS required_objects,
  count(*) FILTER (WHERE present) AS present_objects,
  COALESCE(array_agg(object_name ORDER BY object_name) FILTER (WHERE NOT present), ARRAY[]::text[]) AS missing_objects,
  bool_and(present) AS catalogue_ready
FROM checked
GROUP BY feature, version
ORDER BY version, feature;
