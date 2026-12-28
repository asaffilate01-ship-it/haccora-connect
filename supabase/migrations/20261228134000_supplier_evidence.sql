begin;
create table public.supplier_order_evidence (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 location_id uuid not null references public.locations(id),
 order_id uuid not null references public.purchase_orders(id),
 supplier_id uuid not null references public.suppliers(id),
 actor_id uuid not null,
 kind text not null check(kind in ('acknowledgement','substitution','invoice','credit')),
 reference text not null check(char_length(reference) between 1 and 100),
 pence bigint not null check(pence between 0 and 9999999999),
 created_at timestamptz not null default now()
);
create unique index supplier_document_once on public.supplier_order_evidence(organization_id,supplier_id,kind,lower(reference)) where kind in ('invoice','credit');
create unique index supplier_event_once on public.supplier_order_evidence(order_id,kind,lower(reference));
alter table public.supplier_order_evidence enable row level security;
revoke all on public.supplier_order_evidence from public,anon,authenticated;

-- Evidence from a manually received supplier document. No external side effects.
create function public.supplier_evidence(p_org uuid,p_site uuid,p_actor uuid,p_order uuid,
 p_kind text default null,p_reference text default null,p_pence bigint default 0)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 o public.purchase_orders%rowtype; vendor uuid; prev public.supplier_order_evidence%rowtype;
 invoiced bigint; credited bigint; history jsonb;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or
 public.purchase_order_site_permission(p_org,p_site,'purchasing.approvePO') is not true
 then raise exception 'Purchasing approval required' using errcode='42501'; end if;
 select * into o from public.purchase_orders where id=p_order and organization_id=p_org and location_id=p_site for update;
 if not found or o.status not in ('sent','partial','received') then raise exception 'Dispatched order required'; end if;
 select supplier_id into vendor from public.purchase_draft_requests where order_id=p_order and organization_id=p_org and location_id=p_site;
 if vendor is null then raise exception 'Verified supplier link required'; end if;
 if p_kind is not null then
   if p_kind not in ('acknowledgement','substitution','invoice','credit')
   or p_reference is null or p_reference !~ '^[A-Za-z0-9][A-Za-z0-9./_-]{0,99}$'
   or p_pence is null or p_pence not between 0 and 9999999999
   or (p_kind in ('invoice','credit'))<>(p_pence>0)
   then raise exception 'Invalid document'; end if;
   select * into prev from public.supplier_order_evidence where order_id=p_order and kind=p_kind and lower(reference)=lower(p_reference);
   if found then
     if prev.pence<>p_pence then raise exception 'Document amount conflict'; end if;
   else
     insert into public.supplier_order_evidence(organization_id,location_id,order_id,supplier_id,actor_id,kind,reference,pence)
     values(p_org,p_site,p_order,vendor,p_actor,p_kind,p_reference,p_pence);
   end if;
 end if;
 select coalesce(sum(pence) filter(where kind='invoice'),0),coalesce(sum(pence) filter(where kind='credit'),0),
 coalesce(jsonb_agg(jsonb_build_object('kind',kind,'reference',reference,'pence',pence,'at',created_at) order by created_at desc,id),'[]'::jsonb)
 into invoiced,credited,history from public.supplier_order_evidence where order_id=p_order;
 if credited>invoiced then raise exception 'Credit exceeds documented invoices'; end if;
 return jsonb_build_object('order',p_order,'site',p_site,'org',p_org,'actor',p_actor,'invoices',invoiced,'credits',credited,
 'variance',case when invoiced>0 then invoiced-credited-round(o.total_eur*100) end,'documents',history);
end $$;
revoke all on function public.supplier_evidence(uuid,uuid,uuid,uuid,text,text,bigint) from public,anon;
grant execute on function public.supplier_evidence(uuid,uuid,uuid,uuid,text,text,bigint) to authenticated;
commit;
