-- Forward-only review candidate, not in the automatic migration directory.
-- Reuse the existing stock, expiry, cleaning, equipment and immutable scan/event registers.
-- Apply only in disposable CI or through the approved managed migration process.
begin;

create table public.asset_operational_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  asset_id uuid not null references public.assets(id) on delete restrict,
  stock_item_id uuid references public.stock_items(id) on delete restrict,
  expiry_item_id uuid references public.expiry_items(id) on delete restrict,
  cleaning_task_id uuid references public.cleaning_tasks(id) on delete restrict,
  expected_qty numeric,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(stock_item_id,expiry_item_id,cleaning_task_id)=1),
  check ((stock_item_id is not null and expected_qty is not null and expected_qty between 0 and 1000000000)
      or (stock_item_id is null and expected_qty is null)),
  unique(asset_id,stock_item_id),
  unique(expiry_item_id),
  unique(cleaning_task_id)
);
alter table public.asset_operational_links enable row level security;
create trigger asset_operational_links_audit after insert or delete on public.asset_operational_links
for each row execute function public.capture_audit_event();
revoke all on public.asset_operational_links from public,anon,authenticated;
grant select,insert,delete on public.asset_operational_links to authenticated;
grant all on public.asset_operational_links to service_role;

-- Explicit current site and active membership, rather than an asset's display name.
create function public.asset_workspace_access(p_asset uuid,p_manage boolean)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
  select auth.uid() is not null and exists (
    select 1 from public.assets a
    where a.id=p_asset and a.retired_at is null
      and a.organization_id=public.current_organization_id()
      and a.location_id=public.current_location_id()
      and a.location_id is not null
      and exists (
        select 1 from public.organization_memberships m
        join public.organizations o on o.id=m.organization_id
        where m.organization_id=a.organization_id and m.user_id=auth.uid()
          and m.status='active' and o.service_status='active' and o.archived_at is null
          and (m.role in ('owner','manager') or
            (not p_manage and m.role in ('chef','staff') and m.default_location_id=a.location_id))
      )
      and (public.has_org_permission(a.organization_id,'assets.manage')
        or (not p_manage and public.has_org_permission(a.organization_id,'assets.record')))
  );
$$;
revoke all on function public.asset_workspace_access(uuid,boolean) from public,anon;
grant execute on function public.asset_workspace_access(uuid,boolean) to authenticated;

create policy asset_operational_links_read on public.asset_operational_links for select to authenticated
using (public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id());
create policy asset_operational_links_insert on public.asset_operational_links for insert to authenticated
with check (
  public.asset_workspace_access(asset_id,true)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id()
  and created_by=auth.uid()
  and (
    (stock_item_id is not null and exists (
      select 1 from public.stock_items s where s.id=stock_item_id
        and s.organization_id=asset_operational_links.organization_id and s.location_id=asset_operational_links.location_id))
    or (expiry_item_id is not null and exists (
      select 1 from public.expiry_items e where e.id=expiry_item_id and e.status='active'
        and e.organization_id=asset_operational_links.organization_id and e.location_id=asset_operational_links.location_id))
    or (cleaning_task_id is not null and exists (
      select 1 from public.cleaning_tasks t where t.id=cleaning_task_id and t.active
        and t.organization_id=asset_operational_links.organization_id and t.location_id=asset_operational_links.location_id))
  )
);
create policy asset_operational_links_delete on public.asset_operational_links for delete to authenticated
using (public.asset_workspace_access(asset_id,true)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id());

-- The linked source row remains authoritative. No inventory balance is duplicated.
create function public.link_asset_workspace_item(p_asset uuid,p_kind text,p_source uuid,p_qty numeric default null)
returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true then
    raise exception 'asset setup unavailable' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('expected','contents','cleaning') or p_source is null
    or (p_kind='expected' and (p_qty is null or not (p_qty between 0 and 1000000000)))
    or (p_kind<>'expected' and p_qty is not null) then
    raise exception 'invalid asset assignment' using errcode='22023';
  end if;
  insert into public.asset_operational_links(organization_id,location_id,asset_id,stock_item_id,expiry_item_id,cleaning_task_id,expected_qty)
  values(public.current_organization_id(),public.current_location_id(),p_asset,
    case when p_kind='expected' then p_source end,case when p_kind='contents' then p_source end,
    case when p_kind='cleaning' then p_source end,p_qty) returning id into v_id;
  return v_id;
end $$;
create function public.unlink_asset_workspace_item(p_asset uuid,p_link uuid)
returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true then
    raise exception 'asset setup unavailable' using errcode='42501';
  end if;
  delete from public.asset_operational_links where id=p_link and asset_id=p_asset returning id into v_id;
  if v_id is null then raise exception 'assignment unavailable' using errcode='42501'; end if;
  return v_id;
end $$;

create table public.asset_day_checks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  asset_id uuid not null references public.assets(id) on delete restrict,
  event_id uuid not null unique references public.asset_events(id) on delete restrict,
  scan_id uuid not null unique references public.asset_scans(id) on delete restrict,
  phase text not null check (phase in ('opening','closing')),
  operating_day date not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict
);
alter table public.asset_day_checks enable row level security;
create trigger asset_day_checks_audit after insert on public.asset_day_checks
for each row execute function public.capture_audit_event();
revoke all on public.asset_day_checks from public,anon,authenticated;
grant select,insert on public.asset_day_checks to authenticated;
grant all on public.asset_day_checks to service_role;
create policy asset_day_checks_read on public.asset_day_checks for select to authenticated
using (public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id());
create policy asset_day_checks_insert on public.asset_day_checks for insert to authenticated
with check (public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id()
  and created_by=auth.uid() and exists (
    select 1 from public.asset_events e join public.asset_scans s on s.id=e.scan_session_id
    where e.id=event_id and s.id=scan_id and e.asset_id=asset_day_checks.asset_id
      and s.asset_id=e.asset_id and e.organization_id=asset_day_checks.organization_id
      and s.organization_id=e.organization_id and e.location_id=asset_day_checks.location_id
      and s.location_id=e.location_id and e.recorded_by=auth.uid() and s.scanner_user_id=auth.uid()
      and s.source in ('web_camera','native_camera')
      and s.scanned_at between e.recorded_at-interval '30 minutes' and e.recorded_at
      and operating_day=(e.recorded_at at time zone 'Europe/London')::date
      and e.event_type='inspection' and e.outcome in ('pass','fail')
      and char_length(btrim(coalesce(e.notes,''))) between 2 and 4000
      and (e.outcome='pass' or char_length(btrim(coalesce(e.corrective_action,''))) between 2 and 4000)
      and (e.measured_value is null or (e.measured_value between -100 and 200 and e.measured_unit='°C'))
      and (e.measured_value is not null or not exists (
        select 1 from public.assets a where a.id=e.asset_id and lower(coalesce(a.category,'')) in
          ('fridge','freezer','chiller','cold_room','walk_in_fridge','walk_in_freezer')))
      and e.title=case phase when 'opening' then 'Opening equipment check' else 'Closing equipment check' end
  ));

create function public.get_asset_workspace(p_asset uuid)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_manage boolean;
  v_day date := (statement_timestamp() at time zone 'Europe/London')::date;
  v_links jsonb;
  v_choices jsonb := '[]'::jsonb;
  v_checks jsonb;
begin
  if public.asset_workspace_access(p_asset,false) is distinct from true then
    raise exception 'asset workspace unavailable' using errcode='42501';
  end if;
  v_manage := public.asset_workspace_access(p_asset,true);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.kind,q.name,q.id),'[]'::jsonb) into v_links
  from (
    select l.id,'expected'::text as kind,s.name,s.unit,l.expected_qty as quantity,
      null::date as expires_on,null::text as batch,null::text as instruction,true as active
    from public.asset_operational_links l join public.stock_items s on s.id=l.stock_item_id
      and s.organization_id=v_org and s.location_id=v_site
    where l.asset_id=p_asset
    union all
    select l.id,'contents',e.name,e.unit,e.qty,e.expires_on,e.batch,null,e.status='active'
    from public.asset_operational_links l join public.expiry_items e on e.id=l.expiry_item_id
      and e.organization_id=v_org and e.location_id=v_site
    where l.asset_id=p_asset
    union all
    select l.id,'cleaning',t.area,null,null,null,null,t.instruction,t.active
    from public.asset_operational_links l join public.cleaning_tasks t on t.id=l.cleaning_task_id
      and t.organization_id=v_org and t.location_id=v_site
    where l.asset_id=p_asset
  ) q;
  if jsonb_array_length(v_links)>500 or jsonb_array_length(v_links)<>(
    select count(*) from public.asset_operational_links where asset_id=p_asset
  ) then raise exception 'asset evidence incomplete or exceeds review limit'; end if;
  if v_manage then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.kind,q.name,q.id),'[]'::jsonb) into v_choices
    from (
      select s.id,'expected'::text as kind,s.name,s.unit,null::date as expires_on
      from public.stock_items s where s.organization_id=v_org and s.location_id=v_site
        and not exists (select 1 from public.asset_operational_links l where l.asset_id=p_asset and l.stock_item_id=s.id)
      union all
      select e.id,'contents',e.name,e.unit,e.expires_on
      from public.expiry_items e where e.organization_id=v_org and e.location_id=v_site and e.status='active'
        and not exists (select 1 from public.asset_operational_links l where l.expiry_item_id=e.id)
      union all
      select t.id,'cleaning',t.area,null,null
      from public.cleaning_tasks t where t.organization_id=v_org and t.location_id=v_site and t.active
        and not exists (select 1 from public.asset_operational_links l where l.cleaning_task_id=t.id)
    ) q;
    if jsonb_array_length(v_choices)>1000 then raise exception 'source choices exceed review limit'; end if;
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.recorded_at desc,q.id),'[]'::jsonb) into v_checks
  from (
    select distinct on (c.phase) c.id,c.phase,e.outcome,e.recorded_at,e.recorded_by_name,e.measured_value,e.measured_unit
    from public.asset_day_checks c join public.asset_events e on e.id=c.event_id
      and e.asset_id=p_asset and e.organization_id=v_org and e.location_id=v_site
    where c.asset_id=p_asset and c.operating_day=v_day
    order by c.phase,e.recorded_at desc,c.id desc
  ) q;
  return jsonb_build_object('assetId',p_asset,'day',v_day,'canManage',v_manage,
    'links',v_links,'choices',v_choices,'checks',v_checks,
    'canRecord',public.has_org_permission(v_org,'assets.record') is true);
end $$;

create function public.record_asset_day_check(
  p_asset uuid,p_scan uuid,p_phase text,p_outcome text,p_reading numeric,p_notes text,p_action text
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare
  v_event public.asset_events%rowtype;
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_category text;
  v_id uuid;
begin
  if public.asset_workspace_access(p_asset,false) is distinct from true
    or public.has_org_permission(v_org,'assets.record') is distinct from true then
    raise exception 'asset check unavailable' using errcode='42501';
  end if;
  if p_phase is null or p_outcome is null or p_phase not in ('opening','closing') or p_outcome not in ('pass','fail')
    or char_length(btrim(coalesce(p_notes,''))) not between 2 and 4000
    or (p_outcome='fail' and char_length(btrim(coalesce(p_action,''))) not between 2 and 4000)
    or (p_reading is not null and not (p_reading between -100 and 200)) then
    raise exception 'invalid equipment check' using errcode='22023';
  end if;
  select category into v_category from public.assets where id=p_asset;
  if lower(coalesce(v_category,'')) in ('fridge','freezer','chiller','cold_room','walk_in_fridge','walk_in_freezer')
    and p_reading is null then raise exception 'actual temperature reading required' using errcode='22023'; end if;
  if not exists (select 1 from public.asset_scans s where s.id=p_scan and s.asset_id=p_asset
    and s.organization_id=v_org and s.location_id=v_site and s.scanner_user_id=auth.uid()
    and s.source in ('web_camera','native_camera')
    and s.scanned_at between clock_timestamp()-interval '30 minutes' and clock_timestamp()) then
    raise exception 'fresh camera scan required' using errcode='42501';
  end if;
  -- The existing event trigger stamps actor and server time. A unique scan
  -- prevents retrying a committed check as another event; the transaction rolls back.
  insert into public.asset_events(organization_id,location_id,asset_id,event_type,outcome,title,
    notes,measured_value,measured_unit,corrective_action,recorded_by,scan_session_id)
  values(v_org,v_site,p_asset,'inspection',p_outcome,
    case p_phase when 'opening' then 'Opening equipment check' else 'Closing equipment check' end,
    btrim(p_notes),p_reading,case when p_reading is not null then '°C' end,nullif(btrim(p_action),''),auth.uid(),p_scan)
  returning * into v_event;
  insert into public.asset_day_checks(organization_id,location_id,asset_id,event_id,scan_id,phase,operating_day)
  values(v_org,v_site,p_asset,v_event.id,p_scan,p_phase,(v_event.recorded_at at time zone 'Europe/London')::date)
  returning id into v_id;
  return v_id;
end $$;

-- Create a genuine cleaning schedule method and its assignment together.
create function public.create_asset_cleaning_method(
  p_asset uuid,p_area text,p_instruction text,p_frequency text,p_chemical text default null,
  p_contact_minutes integer default null
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare v_task uuid; v_link uuid;
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true then
    raise exception 'asset setup unavailable' using errcode='42501';
  end if;
  if char_length(btrim(coalesce(p_area,''))) not between 2 and 160
    or char_length(btrim(coalesce(p_instruction,''))) not between 3 and 2000
    or p_frequency is null or p_frequency not in ('each_shift','daily','weekly','monthly','as_needed')
    or char_length(coalesce(p_chemical,''))>160
    or (p_contact_minutes is not null and p_contact_minutes not between 0 and 1440) then
    raise exception 'invalid cleaning method' using errcode='22023';
  end if;
  insert into public.cleaning_tasks(organization_id,location_id,area,instruction,frequency,chemical,contact_minutes,created_by)
  values(public.current_organization_id(),public.current_location_id(),btrim(p_area),btrim(p_instruction),
    p_frequency,nullif(btrim(p_chemical),''),p_contact_minutes,auth.uid()) returning id into v_task;
  v_link := public.link_asset_workspace_item(p_asset,'cleaning',v_task,null);
  return v_link;
end $$;
revoke all on function public.create_asset_cleaning_method(uuid,text,text,text,text,integer) from public,anon;
grant execute on function public.create_asset_cleaning_method(uuid,text,text,text,text,integer) to authenticated;

-- Record a source expiry lot and assign it atomically; never alter site stock totals.
create function public.create_asset_contents(
  p_asset uuid,p_name text,p_qty numeric,p_unit text,p_expires_on date,p_batch text default null
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare v_item uuid; v_link uuid; v_name text;
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true then
    raise exception 'asset setup unavailable' using errcode='42501';
  end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 160
    or p_qty is null or not (p_qty between 0.001 and 1000000000)
    or char_length(btrim(coalesce(p_unit,''))) not between 1 and 20
    or p_expires_on is null or p_expires_on not between date '1900-01-01' and date '2100-12-31'
    or char_length(coalesce(p_batch,''))>160 then
    raise exception 'invalid asset contents' using errcode='22023';
  end if;
  select name into v_name from public.assets where id=p_asset;
  insert into public.expiry_items(user_id,organization_id,location_id,name,location,batch,qty,unit,expires_on,status)
  values(auth.uid(),public.current_organization_id(),public.current_location_id(),btrim(p_name),v_name,
    nullif(btrim(p_batch),''),p_qty,btrim(p_unit),p_expires_on,'active') returning id into v_item;
  v_link := public.link_asset_workspace_item(p_asset,'contents',v_item,null);
  return v_link;
end $$;
revoke all on function public.create_asset_contents(uuid,text,numeric,text,date,text) from public,anon;
grant execute on function public.create_asset_contents(uuid,text,numeric,text,date,text) to authenticated;

revoke all on function public.get_asset_workspace(uuid),
  public.link_asset_workspace_item(uuid,text,uuid,numeric),
  public.unlink_asset_workspace_item(uuid,uuid),
  public.record_asset_day_check(uuid,uuid,text,text,numeric,text,text) from public,anon;
grant execute on function public.get_asset_workspace(uuid),
  public.link_asset_workspace_item(uuid,text,uuid,numeric),
  public.unlink_asset_workspace_item(uuid,uuid),
  public.record_asset_day_check(uuid,uuid,text,text,numeric,text,text) to authenticated;
commit;
