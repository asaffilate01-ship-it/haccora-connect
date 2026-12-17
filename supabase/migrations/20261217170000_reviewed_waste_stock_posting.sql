-- Reviewed exactly-once posting for newly recorded waste. Requires the
-- tracked stock ledger and receipt posting migrations. No historical backfill.
begin;

alter table public.waste_entries add column stock_posting_eligible boolean not null default false;
alter table public.waste_entries alter column stock_posting_eligible set default true;
alter table public.stock_items add column last_stock_waste_id uuid references public.waste_entries(id) on delete restrict;

create policy stock_items_waste_marker_insert_guard on public.stock_items
as restrictive for insert to authenticated with check (last_stock_waste_id is null);
revoke update(last_stock_waste_id) on public.stock_items from public,anon,authenticated;

create unique index stock_waste_source_once on public.stock_movements(organization_id,reference_id)
where movement_type='waste' and reference_table='waste_entries' and balance_before is not null;

-- Preserve the source after any linked movement. Legacy records cannot be
-- promoted to eligible by editing their marker. The row lock taken by the
-- posting routine serialises this guard with source changes.
create function public.guard_posted_waste_source()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='UPDATE' then
    if new.stock_posting_eligible is distinct from old.stock_posting_eligible then
      raise exception 'waste posting eligibility is immutable' using errcode='42501';
    end if;
  end if;
  if exists (
    select 1 from public.stock_movements
    where organization_id=old.organization_id and reference_table='waste_entries'
      and reference_id=old.id and movement_type='waste'
  ) then
    raise exception 'posted waste source is immutable; reconcile separately' using errcode='42501';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_posted_waste_source() from public,anon,authenticated;
create trigger guard_posted_waste_source before update or delete on public.waste_entries
for each row execute function public.guard_posted_waste_source();

-- The existing stock trigger continues to record receipts and adjustments.
-- A protected waste marker adds exactly one source-specific deduction.
create or replace function public.capture_stock_balance_adjustment()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_actor uuid := auth.uid();
  v_before numeric;
  v_receipt public.goods_in_logs%rowtype;
  v_is_receipt boolean := false;
  v_waste public.waste_entries%rowtype;
  v_is_waste boolean := false;
begin
  if v_actor is null then return new; end if;
  if tg_op='INSERT' then
    v_before := 0;
    if new.last_stock_receipt_id is not null or new.last_stock_waste_id is not null then
      raise exception 'receipt marker is transaction managed' using errcode='42501';
    end if;
  else
    v_before := old.qty;
    v_is_receipt := new.last_stock_receipt_id is distinct from old.last_stock_receipt_id;
    v_is_waste := new.last_stock_waste_id is distinct from old.last_stock_waste_id;
  end if;
  if v_is_receipt and v_is_waste then
    raise exception 'only one source marker may change' using errcode='22023';
  end if;
  if new.qty is not distinct from v_before and not v_is_receipt and not v_is_waste then return new; end if;
  if public.stock_site_access(new.organization_id,new.location_id,true) is distinct from true then
    raise exception 'stock adjustment permission required' using errcode='42501';
  end if;
  if v_is_receipt then
    select * into v_receipt from public.goods_in_logs
      where id=new.last_stock_receipt_id and organization_id=new.organization_id
        and location_id=new.location_id;
    if not found or v_receipt.status is distinct from 'accepted'
      or v_receipt.stock_posting_eligible is distinct from true
      or v_receipt.quantity is null or v_receipt.quantity<=0
      or new.qty-v_before is distinct from v_receipt.quantity
      or lower(btrim(new.unit)) is distinct from lower(btrim(v_receipt.unit)) then
      raise exception 'receipt adjustment evidence mismatch' using errcode='22023';
    end if;
    insert into public.stock_movements(
      organization_id,location_id,stock_item_id,movement_type,quantity,
      reference_table,reference_id,idempotency_key,recorded_by,recorded_at,
      balance_before,balance_after,unit_snapshot
    ) values (
      new.organization_id,new.location_id,new.id,'receipt',new.qty-v_before,
      'goods_in_logs',v_receipt.id,public.stock_receipt_identity(v_receipt),
      v_actor,clock_timestamp(),v_before,new.qty,new.unit
    );
  elsif v_is_waste then
    select * into v_waste from public.waste_entries
      where id=new.last_stock_waste_id and organization_id=new.organization_id
        and location_id=new.location_id;
    if not found or v_waste.stock_posting_eligible is distinct from true
      or v_waste.qty is null or not (v_waste.qty between 0.01 and 99999999.99)
      or round(v_waste.qty,2)<>v_waste.qty
      or new.qty-v_before is distinct from -v_waste.qty
      or new.qty<0
      or lower(btrim(new.name)) is distinct from lower(btrim(v_waste.item))
      or lower(btrim(new.unit)) is distinct from lower(btrim(v_waste.unit)) then
      raise exception 'waste adjustment evidence mismatch' using errcode='22023';
    end if;
    insert into public.stock_movements(
      organization_id,location_id,stock_item_id,movement_type,quantity,
      reference_table,reference_id,idempotency_key,recorded_by,recorded_at,
      balance_before,balance_after,unit_snapshot
    ) values (
      new.organization_id,new.location_id,new.id,'waste',new.qty-v_before,
      'waste_entries',v_waste.id,'waste-v1:' || v_waste.id::text,v_actor,clock_timestamp(),v_before,new.qty,new.unit
    );
  else
    insert into public.stock_movements(
      organization_id,location_id,stock_item_id,movement_type,quantity,
      reference_table,reference_id,recorded_by,recorded_at,
      balance_before,balance_after,unit_snapshot
    ) values (
      new.organization_id,new.location_id,new.id,'adjustment',new.qty-v_before,
      'stock_items',new.id,v_actor,clock_timestamp(),v_before,new.qty,new.unit
    );
  end if;
  return new;
end;
$$;
revoke all on function public.capture_stock_balance_adjustment() from public,anon,authenticated;

-- Review only: the caller supplies a source identity, not a company/site.
-- All records and authority are derived from the live selected workspace.
create function public.get_waste_stock_review(p_waste_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_waste public.waste_entries%rowtype;
  v_movement public.stock_movements%rowtype;
  v_candidates jsonb;
  v_count integer;
  v_source jsonb;
begin
  if auth.uid() is null or public.stock_site_access(v_org,v_site,true) is distinct from true then
    raise exception 'stock posting permission required' using errcode='42501';
  end if;
  select * into v_waste from public.waste_entries
    where id=p_waste_id and organization_id=v_org and location_id=v_site;
  if not found then raise exception 'waste source unavailable' using errcode='42501'; end if;
  v_source := jsonb_build_object('id',v_waste.id,'organization_id',v_org,'location_id',v_site,
    'item',v_waste.item,'qty',v_waste.qty,'unit',v_waste.unit,'logged_at',v_waste.logged_at);
  select count(*) into v_count from public.stock_movements
    where organization_id=v_org and reference_table='waste_entries'
      and reference_id=v_waste.id and movement_type='waste';
  if v_count>0 then
    if v_count<>1 then return jsonb_build_object('status','reconcile','source',v_source); end if;
    select * into v_movement from public.stock_movements
      where organization_id=v_org and reference_table='waste_entries'
        and reference_id=v_waste.id and movement_type='waste';
    if v_movement.location_id is distinct from v_site
      or v_movement.balance_before is null
      or v_movement.balance_after is null
      or v_movement.idempotency_key is distinct from ('waste-v1:' || v_waste.id::text)
      or v_movement.quantity is distinct from -v_waste.qty
      or lower(btrim(v_movement.unit_snapshot)) is distinct from lower(btrim(v_waste.unit)) then
      return jsonb_build_object('status','reconcile','source',v_source);
    end if;
    return jsonb_build_object('status','posted','source',v_source,'movement',to_jsonb(v_movement));
  end if;
  if v_waste.stock_posting_eligible is distinct from true
    or v_waste.qty is null or not (v_waste.qty between 0.01 and 99999999.99)
    or round(v_waste.qty,2)<>v_waste.qty or v_waste.logged_at>now()
    or char_length(btrim(coalesce(v_waste.item,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_waste.unit,''))) not between 1 and 20 then
    return jsonb_build_object('status','reconcile','source',v_source);
  end if;
  select count(*) into v_count from public.stock_items
    where organization_id=v_org and location_id=v_site
      and lower(btrim(name))=lower(btrim(v_waste.item))
      and lower(btrim(unit))=lower(btrim(v_waste.unit));
  if v_count>50 then return jsonb_build_object('status','reconcile','source',v_source); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',id,'organization_id',organization_id,'location_id',location_id,
    'name',name,'unit',unit,'qty',qty,'supplier',supplier,'updated_at',updated_at
  ) order by id),'[]'::jsonb) into v_candidates from public.stock_items
    where organization_id=v_org and location_id=v_site
      and lower(btrim(name))=lower(btrim(v_waste.item))
      and lower(btrim(unit))=lower(btrim(v_waste.unit));
  return jsonb_build_object('status','review','source',v_source,'candidates',v_candidates,'count',v_count);
end;
$$;
revoke all on function public.get_waste_stock_review(uuid) from public,anon;
grant execute on function public.get_waste_stock_review(uuid) to authenticated;

create function public.post_waste_to_stock(
  p_waste_id uuid,p_stock_item_id uuid,p_expected_balance numeric,
  p_expected_updated_at timestamptz,p_confirm_not_deducted boolean,
  p_expected_waste_qty numeric,p_expected_waste_name text,p_expected_waste_unit text
) returns jsonb language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_waste public.waste_entries%rowtype;
  v_item public.stock_items%rowtype;
  v_movement public.stock_movements%rowtype;
begin
  if auth.uid() is null or public.stock_site_access(v_org,v_site,true) is distinct from true then
    raise exception 'stock posting permission required' using errcode='42501';
  end if;
  select * into v_waste from public.waste_entries
    where id=p_waste_id and organization_id=v_org and location_id=v_site for update;
  if not found then raise exception 'waste source unavailable' using errcode='42501'; end if;
  if v_waste.qty is distinct from p_expected_waste_qty
    or v_waste.item is distinct from p_expected_waste_name or v_waste.unit is distinct from p_expected_waste_unit then
    raise exception 'waste evidence changed; refresh and review again' using errcode='22023';
  end if;
  if v_waste.stock_posting_eligible is distinct from true then
    raise exception 'legacy waste requires manual reconciliation' using errcode='22023';
  end if;
  select * into v_movement from public.stock_movements
    where organization_id=v_org and reference_table='waste_entries'
      and reference_id=v_waste.id and movement_type='waste' and balance_before is not null;
  if found then
    if v_movement.location_id is distinct from v_site or v_movement.stock_item_id is distinct from p_stock_item_id
      or v_movement.idempotency_key is distinct from ('waste-v1:' || v_waste.id::text)
      or v_movement.quantity is distinct from -v_waste.qty
      or lower(btrim(v_movement.unit_snapshot)) is distinct from lower(btrim(v_waste.unit))
      or exists (select 1 from public.stock_movements where organization_id=v_org
        and reference_table='waste_entries' and reference_id=v_waste.id and movement_type='waste'
        and id<>v_movement.id) then
      raise exception 'waste already posted elsewhere or requires reconciliation' using errcode='22023';
    end if;
    return to_jsonb(v_movement);
  end if;
  if exists (select 1 from public.stock_movements where organization_id=v_org
      and reference_table='waste_entries' and reference_id=v_waste.id and movement_type='waste') then
    raise exception 'legacy movement requires manual reconciliation' using errcode='22023';
  end if;
  if p_confirm_not_deducted is distinct from true then
    raise exception 'confirm waste has not already been deducted' using errcode='22023';
  end if;
  if v_waste.qty is null or not (v_waste.qty between 0.01 and 99999999.99)
    or round(v_waste.qty,2)<>v_waste.qty or v_waste.logged_at>clock_timestamp()
    or char_length(btrim(coalesce(v_waste.item,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_waste.unit,''))) not between 1 and 20 then
    raise exception 'waste evidence is not eligible for posting' using errcode='22023';
  end if;
  select * into v_item from public.stock_items where id=p_stock_item_id
    and organization_id=v_org and location_id=v_site for update;
  if not found then raise exception 'stock item unavailable' using errcode='42501'; end if;
  if lower(btrim(v_item.name)) is distinct from lower(btrim(v_waste.item))
    or lower(btrim(v_item.unit)) is distinct from lower(btrim(v_waste.unit)) then
    raise exception 'stock product or unit mismatch' using errcode='22023';
  end if;
  if v_item.qty is distinct from p_expected_balance or v_item.updated_at is distinct from p_expected_updated_at then
    raise exception 'stock changed; refresh and confirm again' using errcode='22023';
  end if;
  if not (v_item.qty between 0 and 99999999.99) or v_item.qty<v_waste.qty then
    raise exception 'insufficient recorded stock; reconcile instead' using errcode='22023';
  end if;
  update public.stock_items set qty=v_item.qty-v_waste.qty,last_stock_waste_id=v_waste.id
    where id=v_item.id;
  select * into v_movement from public.stock_movements
    where organization_id=v_org and reference_table='waste_entries'
      and reference_id=v_waste.id and movement_type='waste' and balance_before is not null;
  if not found or v_movement.stock_item_id is distinct from v_item.id
    or v_movement.quantity is distinct from -v_waste.qty then
    raise exception 'waste movement not confirmed' using errcode='22023';
  end if;
  return to_jsonb(v_movement);
end;
$$;
revoke all on function public.post_waste_to_stock(uuid,uuid,numeric,timestamptz,boolean,numeric,text,text) from public,anon;
grant execute on function public.post_waste_to_stock(uuid,uuid,numeric,timestamptz,boolean,numeric,text,text) to authenticated;
comment on column public.waste_entries.stock_posting_eligible is
  'Newly created evidence is eligible for manual review only; existing evidence is never automatically deducted.';
comment on column public.stock_items.last_stock_waste_id is
  'Transaction-managed source marker; not editable by ordinary clients.';
commit;
