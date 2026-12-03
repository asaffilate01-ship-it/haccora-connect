-- Reviewed, exactly-once posting of a newly recorded accepted receipt.
-- No historic receipt is automatically credited or marked as posted.
begin;

alter table public.goods_in_logs
  add column stock_posting_eligible boolean not null default false;
alter table public.goods_in_logs alter column stock_posting_eligible set default true;
alter table public.stock_items
  add column last_stock_receipt_id uuid references public.goods_in_logs(id) on delete restrict;

-- The source marker is owned by the posting transaction, not ordinary clients.
create policy stock_items_receipt_marker_insert_guard on public.stock_items
as restrictive for insert to authenticated with check (last_stock_receipt_id is null);
revoke update(last_stock_receipt_id) on public.stock_items from public,anon,authenticated;

-- Existing legacy movement rows have no before/after evidence. Do not
-- retrospectively assert their source uniqueness or delete duplicates.
create unique index stock_receipt_source_once on public.stock_movements(organization_id,reference_id)
where movement_type='receipt' and reference_table='goods_in_logs' and balance_before is not null;

-- Use an unambiguous structured key, not delimiter concatenation. In addition
-- to the immutable receipt ID, refuse another posting with the same documented
-- supplier, delivery note, lot, product and unit in the same kitchen.
create function public.stock_receipt_identity(p_receipt public.goods_in_logs)
returns text language sql stable set search_path=pg_catalog,pg_temp as $$
  select 'goods-in-v1:' || encode(sha256(convert_to(jsonb_build_array(
    p_receipt.location_id,
    lower(btrim(p_receipt.supplier)),
    lower(btrim(p_receipt.delivery_reference)),
    lower(btrim(p_receipt.batch_lot)),
    lower(btrim(p_receipt.product)),
    lower(btrim(p_receipt.unit))
  )::text,'UTF8')),'hex');
$$;
revoke all on function public.stock_receipt_identity(public.goods_in_logs) from public,anon,authenticated;

-- Keep the old generic-adjustment behavior. The protected receipt marker
-- changes only inside the reviewed posting transaction. One stock update
-- emits exactly one movement, never a receipt plus a generic adjustment.
create or replace function public.capture_stock_balance_adjustment()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_actor uuid := auth.uid();
  v_before numeric;
  v_receipt public.goods_in_logs%rowtype;
  v_is_receipt boolean := false;
begin
  if v_actor is null then return new; end if;
  if tg_op='INSERT' then
    v_before := 0;
    if new.last_stock_receipt_id is not null then
      raise exception 'receipt marker is transaction managed' using errcode='42501';
    end if;
  else
    v_before := old.qty;
    v_is_receipt := new.last_stock_receipt_id is distinct from old.last_stock_receipt_id;
  end if;
  if new.qty is not distinct from v_before and not v_is_receipt then return new; end if;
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

create function public.post_goods_in_to_stock(
  p_receipt_id uuid,p_stock_item_id uuid,p_expected_balance numeric,
  p_expected_updated_at timestamptz,p_confirm_unposted boolean
) returns jsonb
language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_receipt public.goods_in_logs%rowtype;
  v_item public.stock_items%rowtype;
  v_movement public.stock_movements%rowtype;
  v_key text;
  v_today date := (clock_timestamp() at time zone 'Europe/London')::date;
begin
  if auth.uid() is null or public.stock_site_access(v_org,v_site,true) is distinct from true then
    raise exception 'receiving permission required' using errcode='42501';
  end if;

  -- Serialise retries of the same source. Restrict the locked row to the
  -- authorised kitchen before inspecting any receipt data.
  select * into v_receipt from public.goods_in_logs
    where id=p_receipt_id and organization_id=v_org and location_id=v_site
    for update;
  if not found then raise exception 'receipt unavailable' using errcode='42501'; end if;
  if v_receipt.stock_posting_eligible is distinct from true then
    raise exception 'legacy receipt requires manual reconciliation' using errcode='22023';
  end if;

  v_key := public.stock_receipt_identity(v_receipt);
  select * into v_movement from public.stock_movements
    where organization_id=v_org and reference_table='goods_in_logs'
      and reference_id=v_receipt.id and movement_type='receipt'
      and balance_before is not null;
  if found then
    if v_movement.location_id is distinct from v_site
      or v_movement.stock_item_id is distinct from p_stock_item_id
      or v_movement.idempotency_key is distinct from v_key
      or v_movement.quantity is distinct from v_receipt.quantity then
      raise exception 'receipt already posted to a different item or requires reconciliation'
        using errcode='22023';
    end if;
    return to_jsonb(v_movement);
  end if;
  if exists (
    select 1 from public.stock_movements
    where organization_id=v_org and reference_table='goods_in_logs'
      and reference_id=v_receipt.id and movement_type='receipt'
  ) then
    raise exception 'legacy movement requires manual reconciliation' using errcode='22023';
  end if;
  if p_confirm_unposted is distinct from true then
    raise exception 'confirm the delivery is not already in stock' using errcode='22023';
  end if;
  if v_receipt.status is distinct from 'accepted'
    or v_receipt.packaging_ok is distinct from true
    or v_receipt.condition_ok is distinct from true
    or v_receipt.allergen_label_ok is distinct from true
    or v_receipt.temp_ok is false
    or (v_receipt.delivery_temp_c is not null and (
      v_receipt.temp_ok is distinct from true or not (v_receipt.delivery_temp_c between -100 and 8)
    ))
    or v_receipt.received_at>clock_timestamp()
    or (v_receipt.use_by is not null and v_receipt.use_by<v_today)
    or v_receipt.quantity is null
    or not (v_receipt.quantity between 0.01 and 99999999.99)
    or round(v_receipt.quantity,2)<>v_receipt.quantity
    or char_length(btrim(coalesce(v_receipt.delivery_reference,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_receipt.batch_lot,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_receipt.product,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_receipt.supplier,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_receipt.unit,''))) not between 1 and 20 then
    raise exception 'receipt is not eligible for inventory posting' using errcode='22023';
  end if;
  if exists (select 1 from public.stock_movements
    where organization_id=v_org and idempotency_key=v_key) then
    raise exception 'matching delivery note and lot already posted; reconcile instead'
      using errcode='22023';
  end if;

  select * into v_item from public.stock_items
    where id=p_stock_item_id and organization_id=v_org and location_id=v_site
    for update;
  if not found then raise exception 'stock item unavailable' using errcode='42501'; end if;
  if lower(btrim(v_item.name)) is distinct from lower(btrim(v_receipt.product))
    or lower(btrim(v_item.unit)) is distinct from lower(btrim(v_receipt.unit))
    or (nullif(btrim(v_item.supplier),'') is not null
      and lower(btrim(v_item.supplier)) is distinct from lower(btrim(v_receipt.supplier))) then
    raise exception 'stock product, supplier or unit mismatch' using errcode='22023';
  end if;
  if v_item.qty is distinct from p_expected_balance
    or v_item.updated_at is distinct from p_expected_updated_at then
    raise exception 'stock changed; refresh and confirm again' using errcode='22023';
  end if;
  if not (v_item.qty between 0 and 99999999.99)
    or v_item.qty+v_receipt.quantity>99999999.99 then
    raise exception 'stock balance requires reconciliation' using errcode='22023';
  end if;

  -- The existing AFTER trigger writes the source-specific movement in this
  -- transaction. Its unique key also protects concurrent duplicate receipts
  -- with distinct IDs. Any error rolls back the quantity update and audit.
  update public.stock_items set qty=v_item.qty+v_receipt.quantity,
    last_stock_receipt_id=v_receipt.id
    where id=v_item.id;
  select * into v_movement from public.stock_movements
    where organization_id=v_org and reference_table='goods_in_logs'
      and reference_id=v_receipt.id and movement_type='receipt'
      and balance_before is not null;
  if not found or v_movement.stock_item_id is distinct from v_item.id
    or v_movement.quantity is distinct from v_receipt.quantity then
    raise exception 'receipt movement not confirmed' using errcode='22023';
  end if;
  return to_jsonb(v_movement);
end;
$$;
revoke all on function public.post_goods_in_to_stock(uuid,uuid,numeric,timestamptz,boolean) from public,anon;
grant execute on function public.post_goods_in_to_stock(uuid,uuid,numeric,timestamptz,boolean) to authenticated;
comment on column public.goods_in_logs.stock_posting_eligible is
  'Rows inserted after the posting migration may be reviewed. Does not prove physical goods are uncounted.';
comment on column public.stock_items.last_stock_receipt_id is
  'Transaction-managed receipt source marker; not editable by ordinary clients.';
commit;
