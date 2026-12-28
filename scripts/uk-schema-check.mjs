// Generate a read-only catalogue check for the current checkout. No writes or customer rows.
import { readdirSync } from "node:fs";
import { schemaRequirements } from "../supabase/functions/_shared/schema-readiness.ts";
const versions = readdirSync("supabase/migrations")
  .filter((x) => /^\d{14}_.*\.sql$/.test(x))
  .map((x) => x.slice(0, 14));
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
console.log(`with required(label,t,cols) as (values ${schemaRequirements.map((row) => "(" + row.map(quote).join(",") + ")").join(",\n")}),
repository(version) as (values ${versions.map((v) => "(" + quote(v) + ")").join(",")}),
routines(signature,caller) as (values
('stock_site_access(uuid,uuid,boolean)','authenticated'),
('purchase_order_site_permission(uuid,uuid,text)','authenticated'),
('post_goods_in_to_stock(uuid,uuid,numeric,timestamptz,boolean)','authenticated'),
('post_waste_to_stock(uuid,uuid,numeric,timestamptz,boolean,numeric,text,text)','authenticated'),
('owner_kitchens(uuid,uuid)','authenticated'),
('create_itemised_purchase(uuid,uuid,uuid,uuid,text,jsonb)','authenticated'),
('can_create_itemised_purchase(uuid,uuid,uuid)','authenticated'),
('supplier_evidence(uuid,uuid,uuid,uuid,text,text,bigint)','authenticated'),
('my_trial_tips(uuid,uuid,boolean)','authenticated'),
('enqueue_trial_tips()','service_role'),
('check_trial_tip(uuid,uuid,uuid)','service_role'),
('get_my_dishbee_runtime(uuid)','authenticated'),
('ingest_dishbee_trace_order(uuid,uuid,text,text,timestamptz,text,jsonb)','service_role')),
access_review as (select signature,caller,to_regprocedure('public.'||signature) as routine from routines),
catalogue as (select label,not exists(select 1 from unnest(string_to_array(cols,',')) col where not exists(select 1 from information_schema.columns i where i.table_schema='public' and i.table_name=t and i.column_name=col)) as available from required)
select
 (select count(*) from access_review) as expected_routines,
 (select array_agg(split_part(signature,'(',1) order by signature) from access_review where routine is null) as missing_routines,
 (select array_agg(signature order by signature) from access_review where routine is not null and
 (not has_function_privilege(caller::name,routine,'EXECUTE') or has_function_privilege('anon',routine,'EXECUTE')
 or (caller='service_role' and has_function_privilege('authenticated',routine,'EXECUTE')))) as unexpected_grants,
 (select array_agg(job order by job) from unnest(array['integration-dispatch','notification-dispatch','operations-dispatch','file-scan']) job
 where not exists(select 1 from public.service_job_heartbeats h where h.job_name=job and h.last_succeeded_at is not null)) as no_success_recorded,
 (select count(*) from catalogue) as checks,
 (select count(*) from catalogue where available) as present,
 (select array_agg(label order by label) from catalogue where not available) as missing_shapes,
 (select array_agg(version order by version) from (select version from repository except select version from supabase_migrations.schema_migrations) a) as repository_only,
 (select array_agg(version order by version) from (select version from supabase_migrations.schema_migrations except select version from repository) b) as hosted_only,
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and not relrowsecurity) as tables_without_rls,
 (select count(*) from public.service_job_heartbeats) as heartbeat_rows;`);
