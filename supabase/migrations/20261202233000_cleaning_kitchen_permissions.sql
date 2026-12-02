-- Enforce the kitchen boundary in the database, independently of UI filters.
-- Existing company-wide owner/manager access is retained. No membership escalation.
begin;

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
revoke update on public.cleaning_tasks from authenticated;
grant update(area,instruction,chemical,contact_minutes,frequency,colour_code,active)
  on public.cleaning_tasks to authenticated;
-- Preserve schedule identity and historical completion references. Retire by
-- setting active=false rather than deleting a configured method.
revoke delete on public.cleaning_tasks from authenticated;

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
commit;
