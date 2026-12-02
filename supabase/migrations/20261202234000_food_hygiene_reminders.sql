-- Queue privacy-preserving qualification review reminders through the existing
-- notification outbox. This is not a statutory certificate expiry policy.
begin;

-- The scheduler reads only the scan fields needed to verify a source.
grant select(document_id,organization_id,storage_path,status)
  on public.file_scan_jobs to service_role;

-- The service client uses invoker RPCs and PostgREST. BYPASSRLS alone does
-- not grant the relation privileges needed to generate, claim and deliver jobs.
grant select(organization_id,user_id,email_enabled,push_enabled,critical_only,weekly_digest,
  start_of_day_enabled,issue_alerts_enabled,expiry_alerts_enabled,start_of_day_local_time)
  on public.notification_preferences to service_role;
grant select(id,organization_id,user_id,role,status,default_location_id,role_profile_id)
  on public.organization_memberships to service_role;
grant select(id,timezone,service_status,archived_at) on public.organizations to service_role;
grant select on public.notification_outbox to service_role;
grant insert(organization_id,recipient_id,channel,template,payload,idempotency_key),
  update(status,attempts,next_attempt_at,processing_at,sent_at,last_error)
  on public.notification_outbox to service_role;
grant select(token,platform,user_id,organization_id,enabled), update(enabled,updated_at)
  on public.device_push_tokens to service_role;

-- PostgREST supplies the conflict columns without an index predicate. A
-- regular unique index still permits multiple legacy NULL keys in PostgreSQL.
create unique index uq_alerts_delivery_idempotency on public.alerts(organization_id,idempotency_key);
drop index public.uq_alerts_org_idempotency;

create function public.food_hygiene_reminder_needed(
  p_organization uuid,p_recipient uuid,p_channel text
) returns boolean language sql stable security invoker set search_path=public,pg_temp as $$
  select exists (
    select 1
    from public.notification_preferences pref
    join public.organization_memberships recipient
      on recipient.organization_id=pref.organization_id and recipient.user_id=pref.user_id
    join public.organizations o on o.id=recipient.organization_id
    left join public.organization_roles rp
      on rp.id=recipient.role_profile_id and rp.organization_id=recipient.organization_id
      and rp.active
    where pref.organization_id=p_organization and pref.user_id=p_recipient
      and recipient.status='active' and recipient.role in ('owner','manager','chef','staff')
      and o.service_status='active' and o.archived_at is null
      and pref.expiry_alerts_enabled and not pref.critical_only
      and (p_channel='in_app' or (p_channel='email' and pref.email_enabled)
        or (p_channel='push' and pref.push_enabled))
      and exists (
        select 1 from public.organization_memberships subject
        left join lateral (
          select q0.* from public.food_hygiene_qualifications q0
          where q0.organization_id=subject.organization_id and q0.membership_id=subject.id
            and q0.subject_user_id=subject.user_id and q0.revoked_at is null
          order by q0.completed_on desc,q0.verified_at desc,q0.id desc limit 1
        ) q on true
        left join public.documents d on d.id=q.document_id and d.organization_id=subject.organization_id
        where subject.organization_id=recipient.organization_id and subject.status='active'
          and subject.role in ('owner','manager','chef','staff')
          and (subject.user_id=recipient.user_id or recipient.role='owner'
            or (recipient.role='manager' and (recipient.role_profile_id is null
              or (rp.id is not null and 'records.signOff'=any(rp.action_permissions)))))
          and (
            q.id is null or d.id is null or d.archived_at is not null
            or d.sha256 is distinct from q.source_sha256
            or d.subject_user_id is distinct from subject.user_id or d.category <> 'training'
            or not exists (select 1 from public.file_scan_jobs j
              where j.document_id=d.id and j.organization_id=subject.organization_id
                and j.storage_path=d.storage_path and j.status='clean')
            or least(q.renewal_due_on,coalesce(q.provider_expires_on,q.renewal_due_on))
              <= (now() at time zone 'Europe/London')::date+30
          )
      )
  );
$$;

create function public.queue_food_hygiene_reminders()
returns integer language plpgsql volatile security invoker set search_path=public,pg_temp as $$
declare
  v_day date := (now() at time zone 'Europe/London')::date;
  v_count integer;
begin
  insert into public.notification_outbox(
    organization_id,recipient_id,channel,template,payload,idempotency_key
  )
  select p.organization_id,p.user_id,c.channel,'food_hygiene_review',
    jsonb_build_object(
      'severity','warning',
      'title','Food hygiene training evidence needs review',
      'message','Open Haccora to review missing, expiring or changed qualification evidence.',
      'route','/app/training','nativeRoute','/training'
    ),
    concat('food-hygiene-review:',v_day,':',p.organization_id,':',p.user_id,':',c.channel)
  from public.notification_preferences p
  cross join (values ('in_app'),('email'),('push')) c(channel)
  where public.food_hygiene_reminder_needed(p.organization_id,p.user_id,c.channel)
  on conflict (idempotency_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.food_hygiene_reminder_needed(uuid,uuid,text),
  public.queue_food_hygiene_reminders() from public,anon,authenticated;
grant execute on function public.food_hygiene_reminder_needed(uuid,uuid,text),
  public.queue_food_hygiene_reminders() to service_role;
commit;
