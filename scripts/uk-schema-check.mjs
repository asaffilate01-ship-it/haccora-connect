// Generate a read-only catalogue check for the current checkout. No writes or customer rows.
import { readdirSync } from "node:fs";
import { schemaRequirements } from "../supabase/functions/_shared/schema-readiness.ts";
const versions = readdirSync("supabase/migrations")
  .filter((x) => /^\d{14}_.*\.sql$/.test(x))
  .map((x) => x.slice(0, 14));
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
console.log(`with required(label,t,cols) as (values ${schemaRequirements.map((row) => "(" + row.map(quote).join(",") + ")").join(",\n")}),
repository(version) as (values ${versions.map((v) => "(" + quote(v) + ")").join(",")}),
catalogue as (select label,not exists(select 1 from unnest(string_to_array(cols,',')) col where not exists(select 1 from information_schema.columns i where i.table_schema='public' and i.table_name=t and i.column_name=col)) as available from required)
select
 (select count(*) from catalogue) as checks,
 (select count(*) from catalogue where available) as present,
 (select array_agg(label order by label) from catalogue where not available) as missing_shapes,
 (select array_agg(version order by version) from (select version from repository except select version from supabase_migrations.schema_migrations) a) as repository_only,
 (select array_agg(version order by version) from (select version from supabase_migrations.schema_migrations except select version from repository) b) as hosted_only,
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and not relrowsecurity) as tables_without_rls,
 (select count(*) from public.service_job_heartbeats) as heartbeat_rows;`);
