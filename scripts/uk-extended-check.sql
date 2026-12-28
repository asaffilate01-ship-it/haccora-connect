-- Read-only. Check exact RPC signatures and caller roles outside the core UK checks.
with required(signature,backend_only) as (
  values
    ('asset_workspace_access(uuid,boolean)',false),
    ('create_asset_cleaning_method(uuid,text,text,text,text,integer)',false),
    ('create_asset_contents(uuid,text,numeric,text,date,text)',false),
    ('get_asset_workspace(uuid)',false),
    ('link_asset_workspace_item(uuid,text,uuid,numeric)',false),
    ('unlink_asset_workspace_item(uuid,uuid)',false),
    ('record_asset_day_check(uuid,uuid,text,text,numeric,text,text)',false),
    ('create_asset_stock_batch(uuid,uuid,numeric,date,text,uuid)',false),
    ('get_asset_stock_batches(uuid)',false),
    ('record_asset_inventory_observation(uuid,uuid,numeric,text,uuid)',false),
    ('get_asset_inventory_observations(uuid)',false),
    ('create_asset_manual_stock(uuid,text,text,text,numeric,numeric,date,text,text,uuid)',false),
    ('get_asset_manual_stock_capability(uuid)',false),
    ('get_my_business_service_requests()',false),
    ('request_business_service(text,text,boolean,boolean)',false),
    ('food_hygiene_reminder_needed(uuid,uuid,text)',true),
    ('queue_food_hygiene_reminders()',true)
), catalog as (
  select *, to_regprocedure('public.'||signature) as routine from required
)
select signature, case
  when routine is null then 'missing'
  when has_function_privilege('anon',routine,'execute') then 'unexpected anonymous grant'
  when has_function_privilege('authenticated',routine,'execute') = backend_only then 'incorrect application grant'
  when backend_only and not has_function_privilege('service_role',routine,'execute') then 'missing backend grant'
  else 'ready' end as result
from catalog order by signature;
