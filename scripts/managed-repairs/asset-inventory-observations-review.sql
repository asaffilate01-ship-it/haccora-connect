-- Forward-only review candidate. Requires asset-workspace-review.sql first.
-- Record physical observations without changing source balances or expiry dates.
begin;

create table public.asset_inventory_observations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  asset_id uuid not null references public.assets(id) on delete restrict,
  assignment_id uuid not null,
  source_kind text not null check (source_kind in ('expected','contents')),
  source_id uuid not null,
  product_name text not null,
  unit text not null,
  batch text,
  expires_on date,
  reference_qty numeric,
  counted_qty numeric not null check (counted_qty between 0 and 1000000000 and counted_qty=round(counted_qty,3)),
  variance numeric generated always as (counted_qty-reference_qty) stored,
  notes text not null default '' check (char_length(notes)<=2000),
  request_id uuid not null,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  recorded_at timestamptz not null,
  check (reference_qty is null or reference_qty between 0 and 1000000000),
  check (char_length(btrim(unit)) between 1 and 20),
  check (char_length(btrim(product_name)) between 1 and 160),
  check ((source_kind='contents')=(expires_on is not null)),
  check (reference_qty is not null and reference_qty=counted_qty or char_length(btrim(notes))>=10),
  unique(organization_id,recorded_by,request_id)
);
create index asset_inventory_observations_asset_history
  on public.asset_inventory_observations(asset_id,assignment_id,recorded_at desc,id desc);
alter table public.asset_inventory_observations enable row level security;
revoke all on public.asset_inventory_observations from public,anon,authenticated;
grant select on public.asset_inventory_observations to authenticated;
-- Only the observations are client inputs. The trigger derives scope, identity,
-- source snapshot and server time; a client cannot supply those columns.
grant insert(asset_id,assignment_id,counted_qty,notes,request_id)
  on public.asset_inventory_observations to authenticated;
grant all on public.asset_inventory_observations to service_role;

create policy asset_inventory_observations_read on public.asset_inventory_observations
for select to authenticated using (
  public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id()
  and location_id=public.current_location_id()
);
create policy asset_inventory_observations_insert on public.asset_inventory_observations
for insert to authenticated with check (
  public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id()
  and location_id=public.current_location_id()
  and recorded_by=auth.uid()
  and public.has_org_permission(organization_id,'assets.record')
);

create function public.derive_asset_inventory_observation()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $body$
declare
  v_link public.asset_operational_links%rowtype;
  v_stock public.stock_items%rowtype;
  v_lot public.expiry_items%rowtype;
begin
  if public.asset_workspace_access(new.asset_id,false) is distinct from true
     or public.has_org_permission(public.current_organization_id(),'assets.record') is distinct from true then
    raise exception 'asset count unavailable' using errcode='42501';
  end if;
  select * into v_link from public.asset_operational_links
    where id=new.assignment_id and asset_id=new.asset_id
      and organization_id=public.current_organization_id()
      and location_id=public.current_location_id();
  if not found then raise exception 'asset assignment unavailable' using errcode='42501'; end if;
  new.organization_id := v_link.organization_id;
  new.location_id := v_link.location_id;
  new.recorded_by := auth.uid();
  new.recorded_at := clock_timestamp();
  new.notes := btrim(coalesce(new.notes,''));
  if v_link.stock_item_id is not null then
    select * into v_stock from public.stock_items where id=v_link.stock_item_id
      and organization_id=v_link.organization_id and location_id=v_link.location_id;
    if not found then raise exception 'stock source unavailable' using errcode='42501'; end if;
    new.source_kind := 'expected';
    new.source_id := v_stock.id;
    new.product_name := v_stock.name;
    new.unit := v_stock.unit;
    new.reference_qty := v_link.expected_qty;
    new.expires_on := null;
    new.batch := null;
  elsif v_link.expiry_item_id is not null then
    select * into v_lot from public.expiry_items where id=v_link.expiry_item_id
      and organization_id=v_link.organization_id and location_id=v_link.location_id
      and status='active';
    if not found then raise exception 'active batch unavailable' using errcode='42501'; end if;
    new.source_kind := 'contents';
    new.source_id := v_lot.id;
    new.product_name := v_lot.name;
    new.unit := v_lot.unit;
    new.reference_qty := v_lot.qty;
    new.expires_on := v_lot.expires_on;
    new.batch := v_lot.batch;
  else
    raise exception 'only product and batch counts are supported' using errcode='22023';
  end if;
  if new.unit is null or char_length(btrim(new.unit))=0 then
    raise exception 'source unit requires review' using errcode='22023';
  end if;
  if new.counted_qty is null or not (new.counted_qty between 0 and 1000000000)
     or round(new.counted_qty,3)<>new.counted_qty then
    raise exception 'invalid physical count' using errcode='22023';
  end if;
  if new.counted_qty is distinct from new.reference_qty and char_length(new.notes)<10 then
    raise exception 'variance or unknown reference needs an observation note' using errcode='22023';
  end if;
  return new;
end $body$;
revoke all on function public.derive_asset_inventory_observation() from public,anon,authenticated;
create trigger asset_inventory_observations_derive before insert on public.asset_inventory_observations
for each row execute function public.derive_asset_inventory_observation();
create trigger asset_inventory_observations_audit after insert on public.asset_inventory_observations
for each row execute function public.capture_audit_event();

create function public.record_asset_inventory_observation(
  p_asset uuid,p_assignment uuid,p_count numeric,p_notes text,p_request uuid
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $body$
declare v_existing public.asset_inventory_observations%rowtype; v_id uuid;
begin
  if public.asset_workspace_access(p_asset,false) is distinct from true
     or public.has_org_permission(public.current_organization_id(),'assets.record') is distinct from true then
    raise exception 'asset count unavailable' using errcode='42501';
  end if;
  if p_request is null or p_assignment is null or p_count is null
     or not (p_count between 0 and 1000000000) or round(p_count,3)<>p_count
     or char_length(coalesce(p_notes,''))>2000 then
    raise exception 'invalid physical observation' using errcode='22023';
  end if;
  select * into v_existing from public.asset_inventory_observations
    where organization_id=public.current_organization_id() and recorded_by=auth.uid()
      and request_id=p_request;
  if not found then
    insert into public.asset_inventory_observations(asset_id,assignment_id,counted_qty,notes,request_id)
    values(p_asset,p_assignment,p_count,btrim(coalesce(p_notes,'')),p_request)
    on conflict(organization_id,recorded_by,request_id) do nothing returning id into v_id;
    if v_id is not null then return v_id; end if;
    select * into v_existing from public.asset_inventory_observations
      where organization_id=public.current_organization_id() and recorded_by=auth.uid()
        and request_id=p_request;
  end if;
  if v_existing.id is null or v_existing.asset_id is distinct from p_asset
    or v_existing.assignment_id is distinct from p_assignment
    or v_existing.counted_qty is distinct from p_count
    or v_existing.notes is distinct from btrim(coalesce(p_notes,'')) then
    raise exception 'observation request conflicts with an existing record' using errcode='22023';
  end if;
  return v_existing.id;
end $body$;

create function public.get_asset_inventory_observations(p_asset uuid)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $body$
declare v_rows jsonb;
begin
  if public.asset_workspace_access(p_asset,false) is distinct from true then
    raise exception 'asset count unavailable' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.recorded_at desc,q.id),'[]'::jsonb) into v_rows
  from (
    select distinct on (o.assignment_id) o.id,o.assignment_id,o.source_kind,
      o.product_name,o.unit,o.reference_qty,o.counted_qty,o.variance,
      o.recorded_at,o.batch,o.expires_on
    from public.asset_inventory_observations o
    join public.asset_operational_links l on l.id=o.assignment_id and l.asset_id=o.asset_id
      and l.organization_id=o.organization_id and l.location_id=o.location_id
    where o.asset_id=p_asset
    order by o.assignment_id,o.recorded_at desc,o.id desc
  ) q;
  if jsonb_array_length(v_rows)>500 then raise exception 'count evidence exceeds review limit'; end if;
  return jsonb_build_object('assetId',p_asset,'observations',v_rows,
    'canRecord',public.has_org_permission(public.current_organization_id(),'assets.record') is true);
end $body$;
revoke all on function public.record_asset_inventory_observation(uuid,uuid,numeric,text,uuid),
  public.get_asset_inventory_observations(uuid) from public,anon;
grant execute on function public.record_asset_inventory_observation(uuid,uuid,numeric,text,uuid),
  public.get_asset_inventory_observations(uuid) to authenticated;
commit;
