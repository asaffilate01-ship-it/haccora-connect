-- Explicit opt-in for first-week service tips. No recurring job or provider activation here.
begin;
create table public.trial_tip_preferences (
 organization_id uuid not null,
 user_id uuid not null,
 enabled boolean not null,
 changed_at timestamptz not null default now(),
 primary key(organization_id,user_id),
 foreign key(organization_id,user_id) references public.organization_memberships(organization_id,user_id) on delete cascade
);
alter table public.trial_tip_preferences enable row level security;
revoke all on public.trial_tip_preferences from public,anon,authenticated;

create function public.my_trial_tips(p_org uuid,p_actor uuid,p_enable boolean default null)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor then raise insufficient_privilege; end if;
 if p_enable is true and (p_org is distinct from public.current_organization_id() or not exists (
   select 1 from public.organization_memberships m
   join public.organizations o on o.id=m.organization_id
   join public.subscriptions s on s.organization_id=o.id
   join public.notification_preferences n on n.organization_id=o.id and n.user_id=m.user_id
   where m.organization_id=p_org and m.user_id=p_actor and m.role in ('owner','manager')
     and m.status='active' and o.archived_at is null and o.service_status='active'
     and o.access_approval_type='trial' and o.access_approved_at<=now()
     and (now() at time zone 'Europe/London')::date-(o.access_approved_at at time zone 'Europe/London')::date between 0 and 6
     and s.status='trialing' and s.trial_ends_at>now() and n.email_enabled and not n.critical_only
 )) then raise exception 'Active first week and email preferences required' using errcode='42501'; end if;
 if p_enable is true then
   insert into public.trial_tip_preferences(organization_id,user_id,enabled)
   values(p_org,p_actor,true) on conflict(organization_id,user_id)
   do update set enabled=true,changed_at=now() where not trial_tip_preferences.enabled;
 elsif p_enable is false then
   update public.trial_tip_preferences set enabled=false,changed_at=now() where user_id=p_actor and organization_id=p_org and enabled;
 end if;
 return exists(select 1 from public.trial_tip_preferences where user_id=p_actor and organization_id=p_org and enabled);
end $$;
revoke all on function public.my_trial_tips(uuid,uuid,boolean) from public,anon;
grant execute on function public.my_trial_tips(uuid,uuid,boolean) to authenticated;

create function public.eligible_trial_tips()
returns table(org uuid, recipient uuid, day_no integer, consent_version timestamptz, local_date date)
language sql stable security definer set search_path=public,pg_temp as $$
 select o.id,t.user_id,d.today-d.first_day+1,t.changed_at,d.today
 from public.trial_tip_preferences t
 join public.organization_memberships m on m.organization_id=t.organization_id and m.user_id=t.user_id
 join public.profiles p on p.id=t.user_id and p.deactivated_at is null
 join public.organizations o on o.id=t.organization_id
 join public.subscriptions s on s.organization_id=t.organization_id
 join public.notification_preferences n on n.organization_id=t.organization_id and n.user_id=t.user_id
 cross join lateral (select (now() at time zone 'Europe/London')::date today,
 (o.access_approved_at at time zone 'Europe/London')::date first_day) d
 where t.enabled and t.changed_at>=o.access_approved_at and o.access_approved_at<=now()
 and o.access_approval_type='trial' and o.archived_at is null and o.service_status='active'
 and s.status='trialing' and s.trial_ends_at>now() and m.status='active' and m.role in ('owner','manager')
 and n.email_enabled and not n.critical_only and d.today-d.first_day between 0 and 6
 and extract(hour from now() at time zone 'Europe/London') between 9 and 17;
$$;
create function public.enqueue_trial_tips() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare affected integer;
begin
 insert into public.notification_outbox(organization_id,recipient_id,channel,template,payload,idempotency_key)
 select org,recipient,'email','uk_trial_tip',jsonb_build_object('day',day_no,'consent',consent_version,'date',local_date),
 'uk_trial_tip:'||org||':'||recipient||':'||local_date
 from public.eligible_trial_tips()
 on conflict(idempotency_key) do nothing;
 get diagnostics affected=row_count;
 return affected;
end $$;
create function public.check_trial_tip(p_job uuid,p_recipient uuid,p_org uuid) returns integer
language sql stable security definer set search_path=public,pg_temp as $$
 select e.day_no from public.eligible_trial_tips() e join public.notification_outbox j
 on j.organization_id=e.org and j.recipient_id=e.recipient
 where j.id=p_job and e.recipient=p_recipient and e.org=p_org and j.status='processing'
 and j.channel='email' and j.template='uk_trial_tip'
 and j.payload=jsonb_build_object('day',e.day_no,'consent',e.consent_version,'date',e.local_date);
$$;
revoke all on function public.eligible_trial_tips(), public.enqueue_trial_tips(), public.check_trial_tip(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.enqueue_trial_tips(),public.check_trial_tip(uuid,uuid,uuid) to service_role;
commit;
