-- Managed review candidate; deploy only with the tracked managed migration process.
-- Requires the stock ledger and asset workspace repairs. No stock balance is changed.
begin;
create table public.asset_stock_batch_associations (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete restrict,
  location_id uuid not null references public.locations(id) on delete restrict,
  asset_id uuid not null references public.assets(id) on delete restrict,
  expected_link_id uuid not null,
  stock_item_id uuid not null references public.stock_items(id) on delete restrict,
  expiry_item_id uuid not null unique references public.expiry_items(id) on delete restrict,
  product_name text not null check (char_length(btrim(product_name)) between 2 and 160),
  unit_snapshot text not null check (char_length(btrim(unit_snapshot)) between 1 and 20),
  quantity numeric not null check (quantity between 0.01 and 99999999.99 and round(quantity,2)=quantity),
  batch_code text not null check (char_length(btrim(batch_code)) between 1 and 160),
  expires_on date not null check (expires_on between date '1900-01-01' and date '2100-12-31'),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp(),
  unique (asset_id,stock_item_id,batch_code,expires_on)
);
alter table public.asset_stock_batch_associations enable row level security;
create trigger asset_stock_batch_associations_audit after insert on public.asset_stock_batch_associations
for each row execute function public.capture_audit_event();
revoke all on public.asset_stock_batch_associations from public,anon,authenticated;
grant select on public.asset_stock_batch_associations to authenticated;
grant insert(id,organization_id,location_id,asset_id,expected_link_id,stock_item_id,expiry_item_id,
  product_name,unit_snapshot,quantity,batch_code,expires_on)
  on public.asset_stock_batch_associations to authenticated;
grant all on public.asset_stock_batch_associations to service_role;
create policy asset_stock_batch_read on public.asset_stock_batch_associations for select to authenticated
using (public.asset_workspace_access(asset_id,false)
  and organization_id=public.current_organization_id() and location_id=public.current_location_id());
create policy asset_stock_batch_insert on public.asset_stock_batch_associations for insert to authenticated
with check (
  organization_id=public.current_organization_id() and location_id=public.current_location_id()
  and public.asset_workspace_access(asset_id,true)
  and public.stock_site_access(organization_id,location_id,true)
  and created_by=auth.uid()
  and batch_code=btrim(batch_code)
  and exists (
    select 1 from public.asset_operational_links t
    join public.stock_items s on s.id=t.stock_item_id
    join public.asset_operational_links b on b.asset_id=t.asset_id and b.expiry_item_id is not null
    join public.expiry_items e on e.id=b.expiry_item_id
    where t.id=asset_stock_batch_associations.expected_link_id
      and t.asset_id=asset_stock_batch_associations.asset_id
      and s.id=asset_stock_batch_associations.stock_item_id
      and e.id=asset_stock_batch_associations.expiry_item_id
      and t.organization_id=asset_stock_batch_associations.organization_id
      and t.location_id=asset_stock_batch_associations.location_id
      and b.organization_id=t.organization_id and b.location_id=t.location_id
      and s.organization_id=t.organization_id and s.location_id=t.location_id
      and e.organization_id=t.organization_id and e.location_id=t.location_id
      and e.user_id=auth.uid() and e.status='active'
      and e.name=s.name and e.unit=s.unit
      and asset_stock_batch_associations.product_name=s.name
      and asset_stock_batch_associations.unit_snapshot=s.unit
      and e.qty=asset_stock_batch_associations.quantity
      and e.batch=asset_stock_batch_associations.batch_code
      and e.expires_on=asset_stock_batch_associations.expires_on
  )
);
create function public.create_asset_stock_batch(
  p_asset uuid,p_expected_link uuid,p_quantity numeric,p_expiry date,p_batch text,p_request uuid
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_lot text := btrim(coalesce(p_batch,''));
  v_stock public.stock_items%rowtype;
  v_prior public.asset_stock_batch_associations%rowtype;
  v_link uuid; v_expiry uuid;
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true
    or public.stock_site_access(v_org,v_site,true) is distinct from true then
    raise exception 'batch setup unavailable' using errcode='42501';
  end if;
  if p_request is null or p_expected_link is null or p_quantity is null
    or not (p_quantity between 0.01 and 99999999.99) or round(p_quantity,2)<>p_quantity
    or p_expiry is null or p_expiry not between date '1900-01-01' and date '2100-12-31'
    or char_length(v_lot) not between 1 and 160 then
    raise exception 'invalid recorded batch' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request::text,0));
  select * into v_prior from public.asset_stock_batch_associations where id=p_request;
  if found then
    if v_prior.asset_id=p_asset and v_prior.organization_id=v_org and v_prior.location_id=v_site
      and v_prior.created_by=auth.uid() and v_prior.expected_link_id=p_expected_link
      and v_prior.quantity=p_quantity and v_prior.expires_on=p_expiry and v_prior.batch_code=v_lot then
      return v_prior.id;
    end if;
    raise exception 'request already used for different evidence' using errcode='22023';
  end if;
  select s.* into v_stock from public.asset_operational_links l
    join public.stock_items s on s.id=l.stock_item_id
    where l.id=p_expected_link and l.asset_id=p_asset
      and l.organization_id=v_org and l.location_id=v_site
      and s.organization_id=v_org and s.location_id=v_site;
  if not found then raise exception 'assigned product unavailable' using errcode='42501'; end if;
  if char_length(btrim(v_stock.name)) not between 2 and 160
    or char_length(btrim(v_stock.unit)) not between 1 and 20
    or v_stock.name<>btrim(v_stock.name) or v_stock.unit<>btrim(v_stock.unit) then
    raise exception 'review product register name and unit first' using errcode='22023';
  end if;
  -- A second request for the same product/asset/lot/date is a conflict, never a duplicate or merge.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    jsonb_build_array(p_asset,v_stock.id,v_lot,p_expiry)::text,1));
  if exists (select 1 from public.asset_stock_batch_associations
    where asset_id=p_asset and stock_item_id=v_stock.id and batch_code=v_lot and expires_on=p_expiry) then
    raise exception 'batch already associated; review existing evidence' using errcode='23505';
  end if;
  v_link := public.create_asset_contents(p_asset,v_stock.name,p_quantity,v_stock.unit,p_expiry,v_lot);
  select expiry_item_id into v_expiry from public.asset_operational_links
    where id=v_link and asset_id=p_asset and organization_id=v_org and location_id=v_site;
  if v_expiry is null then raise exception 'expiry assignment not confirmed'; end if;
  insert into public.asset_stock_batch_associations(
    id,organization_id,location_id,asset_id,expected_link_id,stock_item_id,expiry_item_id,
    product_name,unit_snapshot,quantity,batch_code,expires_on
  ) values(p_request,v_org,v_site,p_asset,p_expected_link,v_stock.id,v_expiry,
    v_stock.name,v_stock.unit,p_quantity,v_lot,p_expiry);
  return p_request;
end $$;
create function public.get_asset_stock_batches(p_asset uuid)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare v_rows jsonb; v_org uuid := public.current_organization_id(); v_site uuid := public.current_location_id();
begin
  if public.asset_workspace_access(p_asset,false) is distinct from true then
    raise exception 'asset batch evidence unavailable' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id),'[]'::jsonb) into v_rows
  from (select a.id,a.stock_item_id,a.expiry_item_id,a.product_name,a.unit_snapshot,a.quantity,
    a.batch_code,a.expires_on,a.created_at,
    exists(select 1 from public.asset_operational_links l
      where l.asset_id=p_asset and l.expiry_item_id=a.expiry_item_id
        and l.organization_id=v_org and l.location_id=v_site) as linked
    from public.asset_stock_batch_associations a
    where a.asset_id=p_asset and a.organization_id=v_org and a.location_id=v_site
    order by a.created_at desc,a.id limit 501) q;
  if jsonb_array_length(v_rows)>500 then raise exception 'batch review exceeds limit'; end if;
  return jsonb_build_object('assetId',p_asset,'canCreate',
    public.asset_workspace_access(p_asset,true) is true
      and public.stock_site_access(v_org,v_site,true) is true,'rows',v_rows);
end $$;
revoke all on function public.create_asset_stock_batch(uuid,uuid,numeric,date,text,uuid),
  public.get_asset_stock_batches(uuid) from public,anon;
grant execute on function public.create_asset_stock_batch(uuid,uuid,numeric,date,text,uuid),
  public.get_asset_stock_batches(uuid) to authenticated;
commit;

