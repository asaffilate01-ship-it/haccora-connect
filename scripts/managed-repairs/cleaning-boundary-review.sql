-- Review candidate only. Not an automatically applied migration.
-- Source: 20261202233000_cleaning_kitchen_permissions.sql (blob b9555ddcdcd871d72255d87d9cfe4e9c9e9b4efd)
-- Target: existing legacy cleaning tables with all new guards absent.
-- No business-data rewrite or migration-journal mutation.
begin;
do $cleaning_guard$
declare
  dep text;
  required record;
begin
  if pg_catalog.to_regprocedure('public.cleaning_member_site_access(uuid,uuid,boolean)') is not null then
    raise exception 'Cleaning candidate blocked: existing site helper';
  end if;
  foreach dep in array array['auth.uid()', 'public.current_organization_id()',
    'public.has_org_role(uuid,public.app_role[])', 'public.has_valid_inspector_grant(uuid,text,uuid)']
  loop
    if pg_catalog.to_regprocedure(dep) is null then
      raise exception 'Cleaning candidate blocked: missing routine %', dep;
    end if;
  end loop;
  for required in select * from (values
    ('cleaning_tasks','id','uuid'),
    ('cleaning_tasks','organization_id','uuid'),
    ('cleaning_tasks','location_id','uuid'),
    ('cleaning_tasks','area','text'),
    ('cleaning_tasks','instruction','text'),
    ('cleaning_tasks','chemical','text'),
    ('cleaning_tasks','contact_minutes','int4'),
    ('cleaning_tasks','frequency','text'),
    ('cleaning_tasks','colour_code','text'),
    ('cleaning_tasks','active','bool'),
    ('cleaning_tasks','created_by','uuid'),
    ('cleaning_completions','organization_id','uuid'),
    ('cleaning_completions','location_id','uuid'),
    ('cleaning_completions','task_id','uuid'),
    ('cleaning_completions','task_area_snapshot','text'),
    ('cleaning_completions','completed_by','uuid'),
    ('cleaning_completions','result','text'),
    ('cleaning_completions','notes','text'),
    ('organization_memberships','organization_id','uuid'),
    ('organization_memberships','user_id','uuid'),
    ('organization_memberships','role','app_role'),
    ('organization_memberships','status','text'),
    ('organization_memberships','default_location_id','uuid'),
    ('organizations','id','uuid'),
    ('organizations','service_status','text'),
    ('organizations','archived_at','timestamptz'),
    ('locations','id','uuid'),
    ('locations','organization_id','uuid'),
    ('locations','is_active','bool')
  ) as columns(table_name,column_name,udt_name)
  loop
    if not exists (select 1 from information_schema.columns c where c.table_schema='public'
      and c.table_name=required.table_name and c.column_name=required.column_name
      and c.udt_name=required.udt_name) then
      raise exception 'Cleaning candidate blocked: missing or changed column %.%', required.table_name,required.column_name;
    end if;
  end loop;
  foreach dep in array array['public.cleaning_tasks','public.cleaning_completions']
  loop
    if not exists (select 1 from pg_catalog.pg_class where oid=pg_catalog.to_regclass(dep)
      and relkind in ('r','p') and relrowsecurity) then
      raise exception 'Cleaning candidate blocked: missing table or RLS %', dep;
    end if;
  end loop;
  if exists (select 1 from pg_policies where schemaname='public' and
    (tablename,policyname) in (('cleaning_tasks','cleaning_tasks_kitchen_read_guard'),
      ('cleaning_tasks','cleaning_tasks_inspector_read'),
      ('cleaning_completions','cleaning_completions_kitchen_read_guard'),
      ('cleaning_completions','cleaning_completions_inspector_read'),
      ('cleaning_tasks','cleaning_tasks_kitchen_insert_guard'),
      ('cleaning_tasks','cleaning_tasks_kitchen_update_guard'),
      ('cleaning_completions','cleaning_completions_kitchen_insert_guard'))) then
    raise exception 'Cleaning candidate blocked: partially installed policies';
  end if;
  if not exists (select 1 from pg_policies where schemaname='public'
    and tablename='cleaning_completions' and policyname='cleaning_completions_insert'
    and cmd='INSERT' and permissive='PERMISSIVE' and roles=ARRAY['authenticated']::name[]) then
    raise exception 'Cleaning candidate blocked: legacy completion policy differs';
  end if;
end
$cleaning_guard$;

-- Enforce the kitchen boundary in the database, independently of UI filters.
-- Existing company-wide owner/manager access is retained. No membership escalation.


create function public.cleaning_member_site_access(
  p_organization uuid, p_location uuid, p_shared_method boolean
) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select auth.uid() is not null
    and p_organization = public.current_organization_id()
    and exists (
      select 1
      from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      where m.organization_id=p_organization and m.user_id=auth.uid()
        and m.status='active' and o.service_status='active' and o.archived_at is null
        and (
          m.role in ('owner','manager')
          or (m.role in ('chef','staff') and m.default_location_id is not null
            and (p_location=m.default_location_id or (p_shared_method and p_location is null)))
        )
    )
    and (p_location is null or exists (
      select 1 from public.locations l where l.id=p_location and l.organization_id=p_organization
    ));
$$;
revoke all on function public.cleaning_member_site_access(uuid,uuid,boolean) from public,anon;
grant execute on function public.cleaning_member_site_access(uuid,uuid,boolean) to authenticated;

-- The restrictive read policies also constrain any legacy permissive policy.
-- Inspector grants are explicit and never permit unassigned completion records.
create policy cleaning_tasks_kitchen_read_guard on public.cleaning_tasks
as restrictive for select to authenticated using (
  public.cleaning_member_site_access(organization_id,location_id,true)
  or public.has_valid_inspector_grant(organization_id,'cleaning',location_id)
);
create policy cleaning_tasks_inspector_read on public.cleaning_tasks
for select to authenticated using (
  public.has_valid_inspector_grant(organization_id,'cleaning',location_id)
);
create policy cleaning_completions_kitchen_read_guard on public.cleaning_completions
as restrictive for select to authenticated using (
  public.cleaning_member_site_access(organization_id,location_id,false)
  or (location_id is not null and public.has_valid_inspector_grant(organization_id,'cleaning',location_id))
);
create policy cleaning_completions_inspector_read on public.cleaning_completions
for select to authenticated using (
  location_id is not null and public.has_valid_inspector_grant(organization_id,'cleaning',location_id)
);

-- Configuration is an organisation manager operation. Shared methods remain
-- available, but methods cannot be reassigned to another kitchen after creation.
create policy cleaning_tasks_kitchen_insert_guard on public.cleaning_tasks
as restrictive for insert to authenticated with check (
  public.cleaning_member_site_access(organization_id,location_id,true)
  and public.has_org_role(organization_id,array['owner','manager']::public.app_role[])
  and created_by=auth.uid()
  and (location_id is null or exists (
    select 1 from public.locations l where l.id=cleaning_tasks.location_id and l.organization_id=cleaning_tasks.organization_id and l.is_active
  ))
);
create policy cleaning_tasks_kitchen_update_guard on public.cleaning_tasks
as restrictive for update to authenticated
using (
  public.cleaning_member_site_access(organization_id,location_id,true)
  and public.has_org_role(organization_id,array['owner','manager']::public.app_role[])
)
with check (
  public.cleaning_member_site_access(organization_id,location_id,true)
  and public.has_org_role(organization_id,array['owner','manager']::public.app_role[])
);
revoke update on public.cleaning_tasks from public,anon,authenticated;
grant update(area,instruction,chemical,contact_minutes,frequency,colour_code,active)
  on public.cleaning_tasks to authenticated;
-- Preserve schedule identity and historical completion references. Retire by
-- setting active=false rather than deleting a configured method.
revoke delete on public.cleaning_tasks from public,anon,authenticated;
-- Completion history must remain append-only, including on older managed grants.
revoke update,delete on public.cleaning_completions from public,anon,authenticated;

drop policy if exists cleaning_completions_insert on public.cleaning_completions;
create policy cleaning_completions_insert on public.cleaning_completions
for insert to authenticated with check (
  public.cleaning_member_site_access(organization_id,location_id,false)
  and location_id is not null
  and completed_by=auth.uid()
  and exists (
    select 1 from public.locations l
    where l.id=cleaning_completions.location_id
      and l.organization_id=cleaning_completions.organization_id and l.is_active
  )
  and exists (
    select 1 from public.cleaning_tasks t
    where t.id=cleaning_completions.task_id
      and t.organization_id=cleaning_completions.organization_id and t.active
      and (t.location_id is null or t.location_id=cleaning_completions.location_id)
      and t.area=cleaning_completions.task_area_snapshot
  )
  and (result='satisfactory' or char_length(btrim(coalesce(notes,'')))>=10)
);
-- Additional restrictive policy guards against a legacy permissive INSERT grant.
create policy cleaning_completions_kitchen_insert_guard on public.cleaning_completions
as restrictive for insert to authenticated with check (
  public.cleaning_member_site_access(organization_id,location_id,false)
  and location_id is not null and completed_by=auth.uid()
  and exists (
    select 1 from public.locations l
    where l.id=cleaning_completions.location_id
      and l.organization_id=cleaning_completions.organization_id and l.is_active
  )
  and exists (
    select 1 from public.cleaning_tasks t
    where t.id=cleaning_completions.task_id
      and t.organization_id=cleaning_completions.organization_id and t.active
      and (t.location_id is null or t.location_id=cleaning_completions.location_id)
      and t.area=cleaning_completions.task_area_snapshot
  )
  and (result='satisfactory' or char_length(btrim(coalesce(notes,'')))>=10)
);

do $cleaning_verify$
declare
  required record;
begin
  for required in select * from (values
    ('cleaning_tasks','cleaning_tasks_kitchen_read_guard','RESTRICTIVE'),
    ('cleaning_tasks','cleaning_tasks_inspector_read','PERMISSIVE'),
    ('cleaning_completions','cleaning_completions_kitchen_read_guard','RESTRICTIVE'),
    ('cleaning_completions','cleaning_completions_inspector_read','PERMISSIVE'),
    ('cleaning_tasks','cleaning_tasks_kitchen_insert_guard','RESTRICTIVE'),
    ('cleaning_tasks','cleaning_tasks_kitchen_update_guard','RESTRICTIVE'),
    ('cleaning_completions','cleaning_completions_kitchen_insert_guard','RESTRICTIVE')
  ) as policies(table_name,policy_name,policy_kind)
  loop
    if not exists (select 1 from pg_policies p where p.schemaname='public'
      and p.tablename=required.table_name and p.policyname=required.policy_name
      and p.permissive=required.policy_kind and p.roles=ARRAY['authenticated']::name[]) then
      raise exception 'Cleaning candidate verification failed: %', required.policy_name;
    end if;
  end loop;
  if pg_catalog.has_table_privilege('authenticated','public.cleaning_tasks','UPDATE')
     or pg_catalog.has_column_privilege('authenticated','public.cleaning_tasks','location_id','UPDATE')
     or pg_catalog.has_column_privilege('authenticated','public.cleaning_tasks','organization_id','UPDATE')
     or pg_catalog.has_column_privilege('authenticated','public.cleaning_tasks','created_by','UPDATE')
     or pg_catalog.has_table_privilege('authenticated','public.cleaning_tasks','DELETE')
     or pg_catalog.has_any_column_privilege('authenticated','public.cleaning_completions','UPDATE')
     or pg_catalog.has_table_privilege('authenticated','public.cleaning_completions','DELETE')
     or pg_catalog.has_function_privilege('anon','public.cleaning_member_site_access(uuid,uuid,boolean)','EXECUTE')
     or not pg_catalog.has_function_privilege('authenticated','public.cleaning_member_site_access(uuid,uuid,boolean)','EXECUTE') then
    raise exception 'Cleaning candidate verification failed: privilege boundary';
  end if;
end
$cleaning_verify$;
commit;
