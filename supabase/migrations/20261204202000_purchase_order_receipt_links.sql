-- Reviewed purchase-order receipt associations; never infer full delivery
-- or stock credit from a header-level order or a single receipt.
begin;

create function public.purchase_order_site_permission(
  p_organization uuid,p_location uuid,p_action text
) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
  select public.stock_site_access(p_organization,p_location,false)
    and p_location is not null and p_location=public.current_location_id()
    and p_action in ('purchasing.approvePO','purchasing.receive')
    and exists (
      select 1 from public.locations l
      where l.id=p_location and l.organization_id=p_organization and l.is_active
    )
    and exists (
      select 1 from public.organization_memberships m
      where m.organization_id=p_organization and m.user_id=auth.uid()
        and m.status='active'
        and (
          (p_action='purchasing.approvePO' and m.role in ('owner','manager'))
          or (p_action='purchasing.receive' and m.role in ('owner','manager','chef'))
        )
        and public.has_org_permission(p_organization,p_action)
        and (
          m.role_profile_id is null or exists (
            select 1 from public.organization_roles r
            where r.id=m.role_profile_id and r.organization_id=p_organization
              and r.active and r.base_role=m.role and p_action=any(r.action_permissions)
          )
        )
    );
$$;
revoke all on function public.purchase_order_site_permission(uuid,uuid,text) from public,anon;
grant execute on function public.purchase_order_site_permission(uuid,uuid,text) to authenticated;

create policy purchase_orders_site_read_guard on public.purchase_orders
as restrictive for select to authenticated using (
  public.stock_site_access(organization_id,location_id,false)
  or (location_id is not null and public.has_valid_inspector_grant(organization_id,'traceability',location_id))
);
create policy purchase_orders_site_insert_guard on public.purchase_orders
as restrictive for insert to authenticated with check (
  (public.purchase_order_site_permission(organization_id,location_id,'purchasing.approvePO')
    or public.purchase_order_site_permission(organization_id,location_id,'purchasing.receive'))
  and created_by=auth.uid() and status='draft'
  and total_eur between 0 and 99999999.99 and line_count>=0
  and char_length(btrim(po_number)) between 1 and 160
  and char_length(btrim(supplier)) between 1 and 160
);
create policy purchase_orders_site_update_guard on public.purchase_orders
as restrictive for update to authenticated
using (public.purchase_order_site_permission(organization_id,location_id,'purchasing.approvePO'))
with check (public.purchase_order_site_permission(organization_id,location_id,'purchasing.approvePO'));

-- Header status cannot be advanced blindly from a browser. The sent state
-- records a human-confirmed external dispatch; it is not an email integration.
-- Existing historical statuses remain unchanged.
revoke update,delete on public.purchase_orders from public,anon,authenticated;
grant update(status) on public.purchase_orders to authenticated;

create function public.guard_purchase_order_status()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if auth.uid() is not null and new.status is distinct from old.status
    and not (old.status='draft' and new.status='sent') then
    raise exception 'order completion requires reviewed line allocation' using errcode='22023';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_purchase_order_status() from public,anon,authenticated;
create trigger purchase_order_status_review_guard
before update of status on public.purchase_orders
for each row execute function public.guard_purchase_order_status();

-- A line inherits visibility from its parent order, including the inspector
-- location boundary. Existing line-writing workflows retain their permissions
-- but must target an authorised selected kitchen.
create policy purchase_order_lines_site_read_guard on public.purchase_order_lines
as restrictive for select to authenticated using (
  exists (select 1 from public.purchase_orders p
    where p.id=purchase_order_id and p.organization_id=purchase_order_lines.organization_id)
);
create policy purchase_order_lines_site_insert_guard on public.purchase_order_lines
as restrictive for insert to authenticated with check (
  exists (select 1 from public.purchase_orders p
    where p.id=purchase_order_id and p.organization_id=purchase_order_lines.organization_id
      and p.status='draft'
      and public.purchase_order_site_permission(p.organization_id,p.location_id,'purchasing.approvePO'))
);
create policy purchase_order_lines_site_update_guard on public.purchase_order_lines
as restrictive for update to authenticated using (
  exists (select 1 from public.purchase_orders p
    where p.id=purchase_order_id and p.organization_id=purchase_order_lines.organization_id
      and p.status='draft'
      and public.purchase_order_site_permission(p.organization_id,p.location_id,'purchasing.approvePO'))
) with check (
  exists (select 1 from public.purchase_orders p
    where p.id=purchase_order_id and p.organization_id=purchase_order_lines.organization_id
      and p.status='draft'
      and public.purchase_order_site_permission(p.organization_id,p.location_id,'purchasing.approvePO'))
);
create policy purchase_order_lines_site_delete_guard on public.purchase_order_lines
as restrictive for delete to authenticated using (
  exists (select 1 from public.purchase_orders p
    where p.id=purchase_order_id and p.organization_id=purchase_order_lines.organization_id
      and p.status='draft'
      and public.purchase_order_site_permission(p.organization_id,p.location_id,'purchasing.approvePO'))
);

create table public.purchase_order_receipt_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  location_id uuid not null,
  purchase_order_id uuid not null,
  receipt_id uuid not null unique references public.goods_in_logs(id) on delete restrict,
  linked_by uuid not null references auth.users(id) on delete restrict,
  linked_at timestamptz not null default clock_timestamp(),
  foreign key (location_id,organization_id)
    references public.locations(id,organization_id) on delete restrict,
  foreign key (purchase_order_id,organization_id)
    references public.purchase_orders(id,organization_id) on delete restrict
);
create index purchase_order_receipt_links_order_idx
  on public.purchase_order_receipt_links(organization_id,location_id,purchase_order_id,linked_at desc,id desc);
alter table public.purchase_order_receipt_links enable row level security;
revoke all on public.purchase_order_receipt_links from public,anon,authenticated;
grant select on public.purchase_order_receipt_links to authenticated;
grant all on public.purchase_order_receipt_links to service_role;
create policy purchase_order_receipt_links_read on public.purchase_order_receipt_links
for select to authenticated using (
  public.stock_site_access(organization_id,location_id,false)
  or public.has_valid_inspector_grant(organization_id,'traceability',location_id)
);
create trigger purchase_order_receipt_link_audit
after insert or update or delete on public.purchase_order_receipt_links
for each row execute function public.capture_audit_event();

create function public.link_purchase_order_receipt(
  p_order_id uuid,p_receipt_id uuid,p_confirm boolean
) returns jsonb
language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_order public.purchase_orders%rowtype;
  v_receipt public.goods_in_logs%rowtype;
  v_link public.purchase_order_receipt_links%rowtype;
begin
  if auth.uid() is null or
    public.purchase_order_site_permission(v_org,v_site,'purchasing.receive') is distinct from true then
    raise exception 'receiving permission required' using errcode='42501';
  end if;
  select * into v_order from public.purchase_orders
    where id=p_order_id and organization_id=v_org and location_id=v_site for update;
  if not found then raise exception 'purchase order unavailable' using errcode='42501'; end if;
  select * into v_receipt from public.goods_in_logs
    where id=p_receipt_id and organization_id=v_org and location_id=v_site for update;
  if not found then raise exception 'receipt unavailable' using errcode='42501'; end if;

  select * into v_link from public.purchase_order_receipt_links where receipt_id=v_receipt.id;
  if found then
    if v_link.organization_id is distinct from v_org or v_link.location_id is distinct from v_site
      or v_link.purchase_order_id is distinct from v_order.id then
      raise exception 'receipt already associated with another order; reconcile manually' using errcode='22023';
    end if;
    return to_jsonb(v_link);
  end if;
  if p_confirm is distinct from true then
    raise exception 'review and confirm the receipt association' using errcode='22023';
  end if;
  if v_order.status not in ('sent','partial','received')
    or v_receipt.status not in ('accepted','partial','rejected')
    or v_receipt.received_at<v_order.created_at
    or v_receipt.received_at>clock_timestamp()
    or lower(btrim(v_receipt.supplier)) is distinct from lower(btrim(v_order.supplier))
    or char_length(btrim(coalesce(v_receipt.delivery_reference,''))) not between 1 and 160
    or char_length(btrim(coalesce(v_receipt.product,''))) not between 1 and 160 then
    raise exception 'receipt does not match the reviewed purchase order' using errcode='22023';
  end if;

  insert into public.purchase_order_receipt_links(
    organization_id,location_id,purchase_order_id,receipt_id,linked_by
  ) values(v_org,v_site,v_order.id,v_receipt.id,auth.uid())
  returning * into v_link;
  return to_jsonb(v_link);
end;
$$;
revoke all on function public.link_purchase_order_receipt(uuid,uuid,boolean) from public,anon;
grant execute on function public.link_purchase_order_receipt(uuid,uuid,boolean) to authenticated;
comment on table public.purchase_order_receipt_links is
  'Human-reviewed immutable receipt associations, not line allocations, invoice approval or stock posting.';
commit;
