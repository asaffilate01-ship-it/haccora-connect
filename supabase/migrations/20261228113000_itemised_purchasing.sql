-- Requires the UK site and receipt controls. Never fall back to organisation-only checks.
begin;
do $$ begin
 if to_regprocedure('public.purchase_order_site_permission(uuid,uuid,text)') is null then
   raise exception 'Install and verify the UK receipt controls first';
 end if;
end $$;

create table public.purchase_draft_requests (
 request_id uuid primary key,
 organization_id uuid not null,
 location_id uuid not null,
 actor_id uuid not null,
 supplier_id uuid not null references public.suppliers(id),
 order_id uuid unique not null references public.purchase_orders(id),
 payload jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.purchase_draft_requests enable row level security;
revoke all on public.purchase_draft_requests from public,anon,authenticated;

create function public.create_itemised_purchase(p_org uuid,p_site uuid,p_actor uuid,p_request uuid,p_supplier text,p_lines jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 vendor uuid; order_key uuid; amount numeric:=0; item jsonb;
 previous public.purchase_draft_requests%rowtype; ref text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or p_request is null
 or (public.purchase_order_site_permission(p_org,p_site,'purchasing.approvePO') is not true
 and public.purchase_order_site_permission(p_org,p_site,'purchasing.receive') is not true)
 then raise exception 'Selected kitchen permission required' using errcode='42501'; end if;
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 50
 or p_supplier is null or char_length(btrim(p_supplier)) not between 1 and 160 or p_supplier<>btrim(p_supplier)
 then raise exception 'Invalid draft'; end if;
 for item in select value from jsonb_array_elements(p_lines) loop
   if jsonb_typeof(item) is distinct from 'object' or
    (item - array['description','unit','quantity','pence']) <> '{}'::jsonb or
    jsonb_typeof(item->'description') is distinct from 'string' or
    jsonb_typeof(item->'unit') is distinct from 'string' or
    char_length(btrim(item->>'description')) not between 1 and 120 or
    char_length(btrim(item->>'unit')) not between 1 and 16 or
    (item->>'description') ~ '[[:cntrl:]]' or (item->>'unit') ~ '[[:cntrl:]]' or
    jsonb_typeof(item->'quantity') is distinct from 'string' or
    (item->>'quantity') !~ '^(0|[1-9][0-9]{0,4})([.][0-9]{1,3})?$' or
    (item->>'quantity')::numeric<=0 or
    jsonb_typeof(item->'pence') is distinct from 'number' or
    (item->>'pence') !~ '^[1-9][0-9]{0,7}$'
   then raise exception 'Invalid order line'; end if;
   amount:=amount+round((item->>'quantity')::numeric*(item->>'pence')::numeric)/100;
 end loop;
 if amount not between 0.01 and 99999999.99 then raise exception 'Invalid amount'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select * into previous from public.purchase_draft_requests where request_id=p_request;
 if found then
   if previous.actor_id<>p_actor or previous.organization_id<>p_org or previous.location_id<>p_site
    or previous.payload is distinct from jsonb_build_array(p_supplier,p_lines)
   then raise exception 'Request conflict'; end if;
   order_key:=previous.order_id;
 else
   select id into strict vendor from public.suppliers
    where organization_id=p_org and location_id=p_site and name=p_supplier and status='approved'
    and (cert_expires_on is null or cert_expires_on >= (now() at time zone 'Europe/London')::date)
    for share;
   order_key:=gen_random_uuid();
   insert into public.purchase_orders(id,organization_id,location_id,created_by,po_number,supplier,status,total_eur,line_count)
   values(order_key,p_org,p_site,p_actor,'PO-'||p_request::text,p_supplier,'draft',amount,jsonb_array_length(p_lines));
   insert into public.purchase_order_lines(organization_id,purchase_order_id,description,quantity,unit,unit_price_eur)
    select p_org,order_key,btrim(value->>'description'),(value->>'quantity')::numeric,
    btrim(value->>'unit'),(value->>'pence')::numeric/100 from jsonb_array_elements(p_lines);
   insert into public.purchase_draft_requests(request_id,organization_id,location_id,actor_id,supplier_id,order_id,payload)
   values(p_request,p_org,p_site,p_actor,vendor,order_key,jsonb_build_array(p_supplier,p_lines));
 end if;
 select po_number into strict ref from public.purchase_orders where id=order_key and organization_id=p_org
  and location_id=p_site and created_by=p_actor and supplier=p_supplier and total_eur=amount
  and line_count=jsonb_array_length(p_lines);
 return jsonb_build_object('request',p_request,'order',order_key,'number',ref,'org',p_org,'site',p_site,
 'actor',p_actor,'count',jsonb_array_length(p_lines),'pence',amount*100);
end $$;
revoke all on function public.create_itemised_purchase(uuid,uuid,uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.create_itemised_purchase(uuid,uuid,uuid,uuid,text,jsonb) to authenticated;
create function public.can_create_itemised_purchase(p_org uuid,p_site uuid,p_actor uuid)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
 select auth.uid()=p_actor and (public.purchase_order_site_permission(p_org,p_site,'purchasing.receive')
 or public.purchase_order_site_permission(p_org,p_site,'purchasing.approvePO'));
$$;
revoke all on function public.can_create_itemised_purchase(uuid,uuid,uuid) from public,anon;
grant execute on function public.can_create_itemised_purchase(uuid,uuid,uuid) to authenticated;
commit;
