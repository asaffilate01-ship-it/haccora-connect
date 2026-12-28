begin;
-- Count only rows visible through the caller's RLS policies.
create function public.owner_kitchens(p_org uuid,p_actor uuid)
returns jsonb language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare day_start date := (now() at time zone 'Europe/London')::date;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or p_org is distinct from public.current_organization_id()
 or not exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id
 where m.user_id=p_actor and m.organization_id=p_org and m.status='active' and m.role='owner'
 and m.role_profile_id is null and o.archived_at is null and o.service_status='active')
 then raise exception 'Active owner required' using errcode='42501'; end if;
 return jsonb_build_object('org',p_org,'actor',p_actor,'asOf',now(),'day',day_start,
 'sites',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'checks',c.total,'done',c.done,
 'issues',i.total,'orders',p.total) order by i.total desc,c.total-c.done desc,l.name,l.id)
 from public.locations l
 cross join lateral (select count(*) total,count(*) filter(where status='completed' and completed_at is not null) done
 from public.checks where organization_id=p_org and location_id=l.id
 and created_at>=day_start::timestamp at time zone 'Europe/London'
 and created_at<(day_start+1)::timestamp at time zone 'Europe/London') c
 cross join lateral (select count(*) total from public.incidents where organization_id=p_org and location_id=l.id
 and severity='high' and status<>'closed') i
 cross join lateral (select count(*) total from public.purchase_orders where organization_id=p_org and location_id=l.id
 and status in ('draft','sent','partial')) p
 where l.organization_id=p_org and l.is_active),'[]'::jsonb));
end $$;
revoke all on function public.owner_kitchens(uuid,uuid) from public,anon;
grant execute on function public.owner_kitchens(uuid,uuid) to authenticated;
commit;
