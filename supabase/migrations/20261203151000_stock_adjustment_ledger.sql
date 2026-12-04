-- Atomic stock adjustments and kitchen boundaries. Historical balances and
-- movements are retained; no receipt or opening balance is inferred retrospectively.
begin;

create function public.stock_site_access(
  p_organization uuid, p_location uuid, p_write boolean
) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select auth.uid() is not null
    and p_organization is not null
    and p_organization=public.current_organization_id()
    and p_write is not null
    and exists (
      select 1
      from public.organization_memberships m
      join public.organizations o on o.id=m.organization_id
      where m.organization_id=p_organization and m.user_id=auth.uid()
        and m.status='active' and o.service_status='active' and o.archived_at is null
        and (
          m.role in ('owner','manager')
          or (m.role in ('chef','staff') and m.default_location_id=p_location)
        )
        and (
          not p_write
          or (
            m.role in ('owner','manager','chef')
            and public.has_org_permission(p_organization,'purchasing.receive')
            and (
              m.role_profile_id is null or exists (
                select 1 from public.organization_roles r
                where r.id=m.role_profile_id and r.organization_id=p_organization
                  and r.active and r.base_role=m.role
                  and 'purchasing.receive'=any(r.action_permissions)
              )
            )
          )
        )
    )
    and (
      (not p_write and p_location is null)
      or exists (
        select 1 from public.locations l
        where l.id=p_location and l.organization_id=p_organization
          and (not p_write or l.is_active)
      )
    )
    and (not p_write or (
      p_location is not null and p_location=public.current_location_id()
    ));
$$;
revoke all on function public.stock_site_access(uuid,uuid,boolean) from public,anon;
grant execute on function public.stock_site_access(uuid,uuid,boolean) to authenticated;

create policy stock_items_site_read_guard on public.stock_items
as restrictive for select to authenticated using (
  public.stock_site_access(organization_id,location_id,false)
);
create policy stock_items_site_insert_guard on public.stock_items
as restrictive for insert to authenticated with check (
  public.stock_site_access(organization_id,location_id,true)
  and created_by=auth.uid()
  and qty between 0 and 1000000000 and par between 0 and 1000000000
  and char_length(btrim(name)) between 1 and 160
  and char_length(btrim(unit)) between 1 and 20
);
create policy stock_items_site_update_guard on public.stock_items
as restrictive for update to authenticated
using (public.stock_site_access(organization_id,location_id,true))
with check (
  public.stock_site_access(organization_id,location_id,true)
  and qty between 0 and 1000000000 and par between 0 and 1000000000
  and char_length(btrim(name)) between 1 and 160
  and char_length(btrim(unit)) between 1 and 20
);

-- Clients cannot rewrite the tenant, kitchen, creator, timestamps, unit or
-- identity of an existing balance. Units/transfers need a reviewed workflow.
revoke update,delete on public.stock_items from public,anon,authenticated;
grant update(name,category,supplier,qty,par) on public.stock_items to authenticated;

alter table public.stock_movements
  add column balance_before numeric,
  add column balance_after numeric,
  add column unit_snapshot text;
alter table public.stock_movements add constraint stock_movement_balance_evidence check (
  (balance_before is null and balance_after is null and unit_snapshot is null)
  or (
    balance_before is not null and balance_after is not null and unit_snapshot is not null
    and balance_before::text not in ('NaN','Infinity','-Infinity')
    and balance_after between 0 and 1000000000
    and char_length(btrim(unit_snapshot)) between 1 and 20
    and quantity=balance_after-balance_before
  )
);
create index stock_movements_site_item_history
  on public.stock_movements(organization_id,location_id,stock_item_id,recorded_at desc,id desc);

-- Existing historical movements without balance evidence remain readable.
-- No ordinary client may fabricate, change or remove a movement independently.
drop policy if exists stock_movements_insert on public.stock_movements;
revoke insert,update,delete on public.stock_movements from public,anon,authenticated;
create policy stock_movements_site_read_guard on public.stock_movements
as restrictive for select to authenticated using (
  public.stock_site_access(organization_id,location_id,false)
  or (location_id is not null and public.has_valid_inspector_grant(organization_id,'traceability',location_id))
);
create policy stock_audit_site_read_guard on public.audit_events
as restrictive for select to authenticated using (
  entity not in ('stock_items','stock_movements')
  or public.stock_site_access(organization_id,location_id,false)
);

-- The trigger and stock update succeed or roll back together. Never label a
-- generic correction as a delivery, waste event, transfer or signed stocktake.
-- System maintenance with no authenticated actor is not projected as a user
-- movement; it retains the existing audit-event trail.
create function public.capture_stock_balance_adjustment()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_actor uuid := auth.uid();
  v_before numeric;
begin
  if v_actor is null then return new; end if;
  if tg_op='INSERT' then v_before := 0;
  else v_before := old.qty; end if;
  if new.qty is not distinct from v_before then return new; end if;
  if public.stock_site_access(new.organization_id,new.location_id,true) is distinct from true then
    raise exception 'stock adjustment permission required' using errcode='42501';
  end if;
  insert into public.stock_movements(
    organization_id,location_id,stock_item_id,movement_type,quantity,
    reference_table,reference_id,recorded_by,recorded_at,
    balance_before,balance_after,unit_snapshot
  ) values (
    new.organization_id,new.location_id,new.id,'adjustment',new.qty-v_before,
    'stock_items',new.id,v_actor,clock_timestamp(),v_before,new.qty,new.unit
  );
  return new;
end;
$$;
revoke all on function public.capture_stock_balance_adjustment() from public,anon,authenticated;
create trigger stock_balance_adjustment
after insert or update of qty on public.stock_items
for each row execute function public.capture_stock_balance_adjustment();

comment on column public.stock_movements.balance_before is
  'Balance immediately before the recorded movement; null for legacy unverified balance history.';
comment on column public.stock_movements.balance_after is
  'Balance committed by the same transaction; null for legacy unverified balance history.';
commit;
