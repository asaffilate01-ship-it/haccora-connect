-- Private, administrator-verified assignments only. A kitchen role never confers vendor access.
create table public.vendor_order_access (
 account uuid not null references auth.users(id) on delete cascade,
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null references public.locations(id),
 supplier_id uuid not null references public.suppliers(id),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 primary key(account,organization_id,location_id,supplier_id)
);
--> statement-breakpoint
create table public.vendor_order_updates (
 order_id uuid not null references public.purchase_orders(id),
 actor uuid not null references auth.users(id),
 event text not null check(event in ('accepted','in_transit','issue')),
 detail text not null check(char_length(detail)<=360),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(order_id,event)
);
--> statement-breakpoint
alter table public.vendor_order_access enable row level security;
--> statement-breakpoint
alter table public.vendor_order_updates enable row level security;
--> statement-breakpoint
revoke all on public.vendor_order_access,public.vendor_order_updates from public,anon,authenticated;
--> statement-breakpoint
create function public.vendor_orders(p_actor uuid,p_order uuid default null,p_event text default null,p_detail text default '',p_buyer boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; item jsonb; prior text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or p_buyer is null
 or not exists(select 1 from public.profiles where id=p_actor and deactivated_at is null)
 then raise exception 'Account required' using errcode='42501';end if;
 if p_buyer and (p_order is null or p_event is not null) then raise exception 'Read only' using errcode='42501'; end if;
 if p_event is not null then
  if p_order is null or p_event not in ('accepted','in_transit','issue') or p_detail is null
   or char_length(p_detail)>360 or (p_event='issue' and btrim(p_detail)='') then raise exception 'Invalid update'; end if;
  perform 1 from public.vendor_order_access a
   join public.purchase_draft_requests d on d.supplier_id=a.supplier_id and d.organization_id=a.organization_id and d.location_id=a.location_id
   join public.purchase_orders o on o.id=d.order_id and o.organization_id=a.organization_id and o.location_id=a.location_id
   where a.account=p_actor and a.revoked_at is null and d.order_id=p_order and o.status in ('sent','partial')
   for update of a,o;
  if not found then raise exception 'Order unavailable' using errcode='42501';end if;
 end if;
 select coalesce(jsonb_agg(entry order by stamp desc),'[]'::jsonb) into result from (
 select o.created_at stamp, jsonb_build_object('id',o.id,'number',o.po_number,'supplier',s.name,'site',l.name,'customer',b.name,
 'state',o.status,'due',o.expected_date,'total',o.total_eur,
 'lines',(select jsonb_agg(jsonb_build_object('name',x.description,'qty',x.quantity,'unit',x.unit) order by x.id) from public.purchase_order_lines x where x.purchase_order_id=o.id and x.organization_id=o.organization_id),
 'updates',coalesce((select jsonb_agg(jsonb_build_object('event',v.event,'detail',v.detail,'at',v.recorded_at) order by v.recorded_at) from public.vendor_order_updates v where v.order_id=o.id),'[]'::jsonb)) entry
 from public.purchase_orders o
 join public.purchase_draft_requests d on d.order_id=o.id and d.organization_id=o.organization_id and d.location_id=o.location_id
 join public.locations l on l.id=o.location_id and l.organization_id=o.organization_id and l.is_active
 join public.organizations b on b.id=o.organization_id and b.archived_at is null and b.service_status='active'
 join public.suppliers s on s.id=d.supplier_id and s.organization_id=o.organization_id and s.location_id=o.location_id and s.name=o.supplier
 where (p_order is null or o.id=p_order) and o.status in ('sent','partial','received')
 and ((p_buyer and public.purchase_order_site_permission(o.organization_id,o.location_id,'purchasing.approvePO'))
 or (not p_buyer and s.status='approved' and s.cert_expires_on >= (now() at time zone 'Europe/London')::date and exists(
 select 1 from public.vendor_order_access a where a.account=p_actor and a.revoked_at is null and a.supplier_id=s.id
 and a.organization_id=o.organization_id and a.location_id=o.location_id and o.created_at>=a.granted_at)))
 order by o.created_at desc,o.id limit 100) q;
 if p_event is null then return result;end if;
 item:=result->0;
 if item is null then raise exception 'Order unavailable' using errcode='42501';end if;
 select detail into prior from public.vendor_order_updates where order_id=p_order and event=p_event;
 if found then
  if prior is distinct from btrim(p_detail) then raise exception 'Update already recorded'; end if;
  return result;
 end if;
 if p_event='in_transit' and not exists(select 1 from public.vendor_order_updates where order_id=p_order and event='accepted')
 then raise exception 'Accept first';end if;
 if exists(select 1 from public.vendor_order_updates where order_id=p_order and event='issue')
 then raise exception 'Buyer review required';end if;
 insert into public.vendor_order_updates(order_id,actor,event,detail) values(p_order,p_actor,p_event,btrim(p_detail));
 return public.vendor_orders(p_actor,p_order);
end $$;
--> statement-breakpoint
revoke all on function public.vendor_orders(uuid,uuid,text,text,boolean) from public,anon;
--> statement-breakpoint
grant execute on function public.vendor_orders(uuid,uuid,text,text,boolean) to authenticated;
