begin;
create table public.wa_supplier_orders(
 order_id uuid primary key references public.purchase_orders(id),
 org uuid not null references public.organizations(id),
 site uuid not null references public.locations(id),
 vendor uuid not null references public.suppliers(id),
 approver uuid not null, phone text not null check(phone ~ '^[+]447[1-57-9][0-9]{8}$'),
 code uuid unique not null default gen_random_uuid(),
 released timestamptz not null default now(), expires timestamptz not null default now()+interval '24 hours',
 state text not null default 'released' check(state in ('released','requested','acknowledged','declined','revoked')),
 notice_state text check(notice_state in ('claimed','accepted','review')),notice_at timestamptz,provider_sid text,
 snapshot text not null, response_at timestamptz
);
create table public.wa_supplier_consent(
 org uuid not null, site uuid not null, vendor uuid not null, phone text not null,
 enabled boolean not null, changed_at timestamptz not null default now(),source_sid text not null,
 primary key(org,site,vendor,phone)
);
alter table public.wa_supplier_consent enable row level security;
revoke all on public.wa_supplier_consent from public,anon,authenticated;
create table public.wa_inbound_receipts(
 sid text primary key, received_at timestamptz not null default now()
);
alter table public.wa_supplier_orders enable row level security;
alter table public.wa_inbound_receipts enable row level security;
revoke all on public.wa_supplier_orders,public.wa_inbound_receipts from public,anon,authenticated;

create function public.wa_order_text(p_order uuid)
returns text language sql stable security definer set search_path=public,pg_temp as $$
 select 'Haccora UK · '||l.name||E'\n'||o.po_number||E'\n'||string_agg(
  x.quantity::text||' '||x.unit||' '||x.description||' @ GBP '||x.unit_price_eur::text,E'\n' order by x.id)
  ||E'\nTotal GBP '||o.total_eur::text
 from public.purchase_orders o join public.locations l on l.organization_id=o.organization_id and l.id=o.location_id and l.is_active
 join public.purchase_order_lines x on x.purchase_order_id=o.id and x.organization_id=o.organization_id
 join public.purchase_draft_requests d on d.order_id=o.id and d.location_id=o.location_id and d.organization_id=o.organization_id
 join public.suppliers s on s.id=d.supplier_id and s.organization_id=o.organization_id and s.location_id=o.location_id and s.name=o.supplier and s.status='approved'
 join public.organizations b on b.id=o.organization_id and b.service_status='active' and b.archived_at is null
 where o.id=p_order and o.status='draft' and s.cert_expires_on >= (now() at time zone 'Europe/London')::date
 group by o.id,l.name
 having count(*)=o.line_count and count(*) between 1 and 50 and sum(round(x.quantity*x.unit_price_eur,2))=o.total_eur
 and bool_and(x.quantity>0 and x.unit_price_eur>0 and (x.description||x.unit) !~ '[[:cntrl:]]')
$$;
revoke all on function public.wa_order_text(uuid) from public,anon,authenticated;

create function public.wa_release(p_org uuid,p_site uuid,p_actor uuid,p_order uuid,p_action text,p_phone text default null,p_preview text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.wa_supplier_orders%rowtype; v uuid; msg text;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or
 public.purchase_order_site_permission(p_org,p_site,'purchasing.approvePO') is not true then
 raise exception 'Approver required' using errcode='42501'; end if;
 select d.supplier_id into strict v from public.purchase_orders o join public.purchase_draft_requests d on d.order_id=o.id and d.organization_id=p_org and d.location_id=p_site
 where o.id=p_order and o.organization_id=p_org and o.location_id=p_site for update of o;
 select * into r from public.wa_supplier_orders where order_id=p_order for update;
 msg:=public.wa_order_text(p_order);
 if p_action='release' then
   if msg is null or length(msg)>1150 or p_preview is distinct from msg or p_phone is null or p_phone !~ '^[+]447[1-57-9][0-9]{8}$'
   or r.state in ('requested','acknowledged','declined') or (r.state='released' and r.expires>now())
   then raise exception 'Release unavailable'; end if;
   insert into public.wa_supplier_orders(order_id,org,site,vendor,approver,phone,snapshot)
   values(p_order,p_org,p_site,v,p_actor,p_phone,msg)
   on conflict(order_id) do update set phone=excluded.phone,code=excluded.code,approver=excluded.approver,released=now(),expires=excluded.expires,state='released',notice_state=null,notice_at=null,provider_sid=null,snapshot=excluded.snapshot,response_at=null returning * into r;
 elsif p_action='revoke' and r.state in ('released','requested') then
   update public.wa_supplier_orders set state='revoked',response_at=now() where order_id=p_order returning * into r;
 elsif p_action is distinct from 'view' then raise exception 'Invalid action'; end if;
 return jsonb_build_object('order',p_order,'org',p_org,'site',p_site,'actor',p_actor,'preview',msg,
 'status',case when r.expires<=now() and r.state in ('released','requested') then 'expired' else coalesce(r.state,'draft') end,
 'notice',r.notice_state,'suffix',right(r.phone,4),'expires',r.expires,'code',case when r.expires>now() and r.state in ('released','requested') then r.code end);
end $$;
revoke all on function public.wa_release(uuid,uuid,uuid,uuid,text,text,text) from public,anon;
grant execute on function public.wa_release(uuid,uuid,uuid,uuid,text,text,text) to authenticated;

create function public.wa_receive(p_org uuid,p_sid text,p_phone text,p_action text,p_code uuid)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.wa_supplier_orders%rowtype; target uuid; fallback text:='This order is unavailable. Contact the kitchen.';
begin
 if p_org is null or p_sid is null or p_sid !~ '^SM[a-fA-F0-9]{32}$' or p_phone is null or p_phone !~ '^[+]447[1-57-9][0-9]{8}$' then raise exception 'Invalid message'; end if;
 insert into public.wa_inbound_receipts(sid) values(p_sid) on conflict do nothing;
 if not found then return null; end if;
 if p_action='STOP' then
  update public.wa_supplier_consent set enabled=false,changed_at=now(),source_sid=p_sid where org=p_org and phone=p_phone;
  update public.wa_supplier_orders set state='revoked',response_at=now() where org=p_org and phone=p_phone and state in ('released','requested');
  return 'Order alerts stopped and open links cancelled.';
 end if;
 select order_id into target from public.wa_supplier_orders where org=p_org and code=p_code and phone=p_phone;
 if not found then return fallback; end if;
 perform 1 from public.purchase_orders where id=target and status='draft' for update;
 if not found then return fallback; end if;
 select * into r from public.wa_supplier_orders where order_id=target and code=p_code and phone=p_phone and org=p_org and expires>now() and state in ('released','requested') for update;
 if not found or public.wa_order_text(target) is distinct from r.snapshot or not exists(
 select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
 where m.user_id=r.approver and m.organization_id=r.org and m.status='active' and m.role in ('owner','manager') and p.deactivated_at is null
 and (m.role_profile_id is null or exists(select 1 from public.organization_roles a where a.id=m.role_profile_id and a.organization_id=r.org and a.base_role=m.role and a.active and 'purchasing.approvePO'=any(a.action_permissions))))
 then return fallback; end if;
 if p_action='ORDER' then
  update public.wa_supplier_orders set state='requested' where order_id=target;
  return r.snapshot||E'\nReply ACK '||p_code||' or DECLINE '||p_code||'. For future WhatsApp order alerts from this kitchen reply SUBSCRIBE '||p_code||'. STOP cancels alerts and open links.';
 elsif p_action='SUBSCRIBE' and r.state='requested' then
  insert into public.wa_supplier_consent(org,site,vendor,phone,enabled,source_sid)
  values(r.org,r.site,r.vendor,p_phone,true,p_sid)
  on conflict(org,site,vendor,phone) do update set enabled=true,changed_at=now(),source_sid=p_sid;
  return 'Future order alerts enabled for this kitchen. Reply STOP at any time.';
 elsif p_action in ('ACK','DECLINE') and r.state='requested' then
  update public.wa_supplier_orders set state=case when p_action='ACK' then 'acknowledged' else 'declined' end,response_at=now() where order_id=target;
  if p_action='ACK' then
    update public.purchase_orders set status='sent' where id=target and status='draft';
    insert into public.supplier_order_evidence(organization_id,location_id,order_id,supplier_id,actor_id,kind,reference,pence)
    values(r.org,r.site,target,r.vendor,r.approver,'acknowledgement','WA-'||p_sid,0);
    return 'Acknowledgement recorded. No receipt or payment has been recorded.';
  end if;
  return 'Decline recorded. Contact the kitchen to agree any changes.';
 end if;
 return fallback;
end $$;
revoke all on function public.wa_receive(uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.wa_receive(uuid,text,text,text,uuid) to service_role;
-- A notice contains only a code for a previously opted-in supplier.
-- Never recycle a claim after an ambiguous provider result.
create function public.wa_claim_notice(p_org uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare target public.wa_supplier_orders%rowtype;
begin
 select w.* into target from public.wa_supplier_orders w
 join public.wa_supplier_consent c on c.org=w.org and c.site=w.site and c.vendor=w.vendor and c.phone=w.phone
 join public.organization_memberships m on m.user_id=w.approver and m.organization_id=w.org
 join public.profiles p on p.id=m.user_id and p.deactivated_at is null
 where w.org=p_org and w.state='released' and w.expires>now()+interval '5 minutes' and w.notice_state is null
 and c.enabled and c.changed_at<w.released and m.status='active' and m.role in ('owner','manager')
 and (m.role_profile_id is null or exists(select 1 from public.organization_roles a where a.id=m.role_profile_id and a.organization_id=w.org and a.base_role=m.role and a.active and 'purchasing.approvePO'=any(a.action_permissions)))
 and public.wa_order_text(w.order_id)=w.snapshot
 order by w.released,w.order_id limit 1 for update of w skip locked;
 if not found then return null;end if;
 update public.wa_supplier_orders set notice_state='claimed',notice_at=now() where order_id=target.order_id;
 return jsonb_build_object('phone',target.phone,'code',target.code);
end $$;
create function public.wa_finish_notice(p_org uuid,p_code uuid,p_sid text)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_sid is not null and p_sid !~ '^(SM|MM)[A-Fa-f0-9]{32}$' then raise exception 'Invalid provider reference';end if;
 update public.wa_supplier_orders set notice_state=case when p_sid is null then 'review' else 'accepted' end,provider_sid=p_sid
 where org=p_org and code=p_code and notice_state='claimed';
 return found;
end $$;
revoke all on function public.wa_claim_notice(uuid),public.wa_finish_notice(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wa_claim_notice(uuid),public.wa_finish_notice(uuid,uuid,text) to service_role;
commit;
