-- Business-defined minimum Level 2 food hygiene evidence; separate from internal quizzes.
-- Do not alter existing training history, expiry dates or tenant policies.
begin;

create table public.food_hygiene_qualifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  membership_id uuid not null references public.organization_memberships(id) on delete restrict,
  subject_user_id uuid not null references auth.users(id) on delete restrict,
  document_id uuid not null references public.documents(id) on delete restrict,
  source_sha256 text not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  qualification_level integer not null check (qualification_level between 2 and 4),
  qualification_title text not null check (char_length(btrim(qualification_title)) between 3 and 160),
  provider text not null check (char_length(btrim(provider)) between 2 and 160),
  certificate_reference text not null check (char_length(btrim(certificate_reference)) between 2 and 120),
  completed_on date not null,
  provider_expires_on date,
  renewal_due_on date not null,
  verified_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  revocation_reason text,
  check (provider_expires_on is null or provider_expires_on >= completed_on),
  check (renewal_due_on >= completed_on),
  check ((revoked_at is null and revoked_by is null and revocation_reason is null)
    or (revoked_at is not null and revoked_by is not null and char_length(btrim(revocation_reason)) >= 10))
);
create unique index food_hygiene_active_document
  on public.food_hygiene_qualifications(organization_id,membership_id,document_id)
  where revoked_at is null;
create index food_hygiene_member_history
  on public.food_hygiene_qualifications(organization_id,membership_id,completed_on desc,verified_at desc);
alter table public.food_hygiene_qualifications enable row level security;
revoke all on public.food_hygiene_qualifications from public, anon, authenticated;
grant all on public.food_hygiene_qualifications to service_role;

create function public.record_food_hygiene_qualification(
  p_membership_id uuid,p_document_id uuid,p_level integer,p_title text,p_provider text,
  p_reference text,p_completed_on date,p_provider_expires_on date,p_renewal_due_on date
) returns uuid language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_member public.organization_memberships%rowtype;
  v_document public.documents%rowtype;
  v_id uuid;
begin
  if auth.uid() is null or not public.has_org_role(v_org,array['owner','manager']::public.app_role[])
     or not public.has_org_permission(v_org,'records.signOff') then
    raise exception 'qualification verifier permission required' using errcode='42501';
  end if;
  if p_level is null or p_level not between 2 and 4
     or char_length(btrim(coalesce(p_title,''))) not between 3 and 160
     or char_length(btrim(coalesce(p_provider,''))) not between 2 and 160
     or char_length(btrim(coalesce(p_reference,''))) not between 2 and 120
     or p_completed_on is null or p_completed_on > v_today
     or p_renewal_due_on is null or p_renewal_due_on < p_completed_on
     or (p_provider_expires_on is not null and p_provider_expires_on < p_completed_on) then
    raise exception 'invalid qualification details' using errcode='22023';
  end if;
  select * into v_member from public.organization_memberships
    where id=p_membership_id and organization_id=v_org and status='active'
      and role in ('owner','manager','chef','staff') for share;
  if not found then raise exception 'member unavailable' using errcode='42501'; end if;
  select * into v_document from public.documents
    where id=p_document_id and organization_id=v_org and category='training'
      and subject_user_id=v_member.user_id and archived_at is null
      and storage_path is not null and sha256 ~ '^[a-f0-9]{64}$' for share;
  if not found or not exists (
    select 1 from public.file_scan_jobs j
    where j.document_id=v_document.id and j.organization_id=v_org
      and j.storage_path=v_document.storage_path and j.status='clean'
  ) then
    raise exception 'reviewed training source required' using errcode='22023';
  end if;
  insert into public.food_hygiene_qualifications(
    organization_id,membership_id,subject_user_id,document_id,source_sha256,
    qualification_level,qualification_title,provider,certificate_reference,
    completed_on,provider_expires_on,renewal_due_on,verified_by
  ) values (
    v_org,v_member.id,v_member.user_id,v_document.id,v_document.sha256,
    p_level,btrim(p_title),btrim(p_provider),btrim(p_reference),
    p_completed_on,p_provider_expires_on,p_renewal_due_on,auth.uid()
  ) returning id into v_id;
  insert into public.tenant_admin_events(organization_id,actor_id,event_type,target_id,metadata)
  values(v_org,auth.uid(),'food_hygiene_verified',v_id,
    jsonb_build_object('membership_id',v_member.id,'document_id',v_document.id,'level',p_level));
  return v_id;
end;
$$;

create function public.revoke_food_hygiene_qualification(p_id uuid,p_reason text)
returns uuid language plpgsql volatile security definer set search_path=public,pg_temp as $$
declare v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
begin
  if auth.uid() is null or not public.has_org_role(v_org,array['owner','manager']::public.app_role[])
     or not public.has_org_permission(v_org,'records.signOff') then
    raise exception 'qualification verifier permission required' using errcode='42501';
  end if;
  if char_length(btrim(coalesce(p_reason,''))) not between 10 and 1000 then
    raise exception 'revocation reason required' using errcode='22023';
  end if;
  update public.food_hygiene_qualifications
    set revoked_at=clock_timestamp(),revoked_by=auth.uid(),revocation_reason=btrim(p_reason)
    where id=p_id and organization_id=v_org and revoked_at is null;
  if not found then raise exception 'qualification unavailable' using errcode='42501'; end if;
  insert into public.tenant_admin_events(organization_id,actor_id,event_type,target_id)
  values(v_org,auth.uid(),'food_hygiene_revoked',p_id);
  return p_id;
end;
$$;

-- Return only the active selected company's membership register. Non-verifiers
-- get their own status only. Inspector access remains in the existing training
-- evidence routes; this new register does not expand inspector scopes.
create function public.get_my_food_hygiene_register()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_today date := (now() at time zone 'Europe/London')::date;
  v_can_verify boolean;
  v_members jsonb;
  v_sources jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not public.has_org_role(v_org,array['owner','manager','chef','staff']::public.app_role[]) then
    raise exception 'active company membership required' using errcode='42501';
  end if;
  v_can_verify := public.has_org_role(v_org,array['owner','manager']::public.app_role[])
    and public.has_org_permission(v_org,'records.signOff');
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',m.id,'name',coalesce(nullif(btrim(p.full_name),''),'Staff member'),
    'role',m.role,'history_count',(select count(*) from public.food_hygiene_qualifications qh where qh.organization_id=v_org and qh.membership_id=m.id),
    'qualification',case when q.id is not null then jsonb_build_object(
      'id',q.id,'level',q.qualification_level,'title',q.qualification_title,'provider',q.provider,
      'reference',q.certificate_reference,'completed_on',q.completed_on,
      'provider_expires_on',q.provider_expires_on,'renewal_due_on',q.renewal_due_on,
      'document_id',q.document_id,'verified_at',q.verified_at) end,
    'status',case
      when q.id is null then 'missing'
      when d.id is null or d.archived_at is not null or d.sha256 is distinct from q.source_sha256
        or d.subject_user_id is distinct from m.user_id or d.category <> 'training'
        or not exists (select 1 from public.file_scan_jobs j where j.document_id=d.id and j.organization_id=v_org and j.storage_path=d.storage_path and j.status='clean') then 'source_review'
      when least(q.renewal_due_on,coalesce(q.provider_expires_on,q.renewal_due_on)) < v_today then 'overdue'
      when least(q.renewal_due_on,coalesce(q.provider_expires_on,q.renewal_due_on)) <= v_today+30 then 'due_soon'
      else 'current' end
  ) order by coalesce(p.full_name,''),m.id),'[]'::jsonb) into v_members
  from public.organization_memberships m
  left join public.profiles p on p.id=m.user_id
  left join lateral (
    select q0.* from public.food_hygiene_qualifications q0
    where q0.organization_id=v_org and q0.membership_id=m.id and q0.subject_user_id=m.user_id
      and q0.revoked_at is null
    order by q0.completed_on desc,q0.verified_at desc,q0.id desc limit 1
  ) q on true
  left join public.documents d on d.id=q.document_id and d.organization_id=v_org
  where m.organization_id=v_org and m.status='active' and m.role in ('owner','manager','chef','staff')
    and (v_can_verify or m.user_id=auth.uid());

  if v_can_verify then
    select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'title',d.title,'member_id',m.id)
      order by d.title,d.id),'[]'::jsonb) into v_sources
    from public.documents d
    join public.organization_memberships m on m.organization_id=v_org and m.user_id=d.subject_user_id
      and m.status='active' and m.role in ('owner','manager','chef','staff')
    where d.organization_id=v_org and d.category='training' and d.archived_at is null
      and d.storage_path is not null and d.sha256 ~ '^[a-f0-9]{64}$'
      and exists (select 1 from public.file_scan_jobs j where j.document_id=d.id and j.organization_id=v_org
        and j.storage_path=d.storage_path and j.status='clean');
  end if;
  return jsonb_build_object('organization_id',v_org,'day',v_today,'can_verify',v_can_verify,
    'members',v_members,'sources',v_sources);
end;
$$;
revoke all on function public.record_food_hygiene_qualification(uuid,uuid,integer,text,text,text,date,date,date),
  public.revoke_food_hygiene_qualification(uuid,text),public.get_my_food_hygiene_register() from public,anon;
grant execute on function public.record_food_hygiene_qualification(uuid,uuid,integer,text,text,text,date,date,date),
  public.revoke_food_hygiene_qualification(uuid,text),public.get_my_food_hygiene_register() to authenticated;
commit;
