-- Separate franchise companies from premises within one company.
-- Linking companies never creates memberships, expands existing RLS or changes billing.
begin;

create table public.franchise_invites (
  id uuid primary key default gen_random_uuid(),
  headquarters_id uuid not null references public.organizations(id) on delete restrict,
  code_hash bytea not null unique,
  management_mode text not null check (management_mode in ('independent','managed')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  cancelled_at timestamptz
);
create table public.franchise_links (
  id uuid primary key default gen_random_uuid(),
  headquarters_id uuid not null references public.organizations(id) on delete restrict,
  franchisee_id uuid not null references public.organizations(id) on delete restrict,
  management_mode text not null check (management_mode in ('independent','managed')),
  invitation_id uuid not null unique references public.franchise_invites(id) on delete restrict,
  accepted_by uuid not null references auth.users(id) on delete restrict,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  check (headquarters_id <> franchisee_id),
  check ((revoked_at is null) = (revoked_by is null))
);
create unique index franchise_one_active_headquarters
  on public.franchise_links(franchisee_id) where revoked_at is null;
create index franchise_headquarters_active
  on public.franchise_links(headquarters_id) where revoked_at is null;
alter table public.franchise_invites enable row level security;
alter table public.franchise_links enable row level security;
revoke all on public.franchise_invites, public.franchise_links from public, anon, authenticated;
grant all on public.franchise_invites, public.franchise_links to service_role;

-- Only actual active tenant memberships enter the switcher. A franchise link
-- does not itself confer an operational role. Managers retain their existing
-- tenant-wide authority; chef/staff choices are limited to their default site.
create function public.get_my_workspace_choices()
returns table(organization_id uuid, organization_name text, location_id uuid, location_name text, role text)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.organization_id, o.name, l.id, l.name, m.role::text
  from public.organization_memberships m
  join public.organizations o on o.id = m.organization_id
  join public.locations l on l.organization_id = m.organization_id and l.is_active
  where auth.uid() is not null and m.user_id = auth.uid() and m.status = 'active'
    and o.service_status = 'active' and o.archived_at is null
    and (m.role in ('owner','manager') or
         (m.role in ('chef','staff') and l.id = m.default_location_id))
  order by o.name, l.name, l.id;
$$;

create function public.select_my_workspace(p_organization uuid, p_location uuid)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.get_my_workspace_choices() choice
    where choice.organization_id = p_organization and choice.location_id = p_location
  ) then raise exception 'workspace not permitted' using errcode = '42501'; end if;
  update public.profiles
    set current_organization_id = p_organization, current_location_id = p_location
    where id = auth.uid();
  if not found then raise exception 'profile not found'; end if;
  return jsonb_build_object('organization_id', p_organization, 'location_id', p_location);
end;
$$;

create function public.create_franchise_invite(p_mode text)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_code uuid := gen_random_uuid();
  v_id uuid;
  v_expiry timestamptz := now() + interval '24 hours';
begin
  if auth.uid() is null or not public.has_org_role(v_org, array['owner']::public.app_role[])
     or coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then
    raise exception 'company owner MFA required' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('independent','managed') then
    raise exception 'invalid management mode' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('haccora-franchise-network', 0));
  if exists (select 1 from public.franchise_links where franchisee_id = v_org and revoked_at is null) then
    raise exception 'nested franchise networks are not supported' using errcode = '23514';
  end if;
  if (select count(*) from public.franchise_invites
      where headquarters_id = v_org and consumed_at is null and cancelled_at is null and expires_at > now()) >= 50 then
    raise exception 'too many outstanding invitations' using errcode = '23514';
  end if;
  insert into public.franchise_invites(headquarters_id, code_hash, management_mode, created_by, expires_at)
  values (v_org, sha256(convert_to(v_code::text,'UTF8')), p_mode, auth.uid(), v_expiry)
  returning id into v_id;
  insert into public.tenant_admin_events(organization_id, actor_id, event_type, target_id, metadata)
  values (v_org, auth.uid(), 'franchise_invite_created', v_id, jsonb_build_object('mode',p_mode));
  return jsonb_build_object('id',v_id,'code',v_code,'expires_at',v_expiry);
end;
$$;

-- The receiving owner must explicitly accept the mode in their own company.
create function public.accept_franchise_invite(p_code uuid, p_mode text)
returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_invite public.franchise_invites%rowtype;
  v_link uuid;
begin
  if auth.uid() is null or not public.has_org_role(v_org, array['owner']::public.app_role[])
     or coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then
    raise exception 'company owner MFA required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('haccora-franchise-network', 0));
  select * into v_invite from public.franchise_invites
    where code_hash = sha256(convert_to(p_code::text,'UTF8'))
      and consumed_at is null and cancelled_at is null and expires_at > now() for update;
  if not found or p_mode is distinct from v_invite.management_mode then
    raise exception 'invitation unavailable or mode does not match' using errcode = '22023';
  end if;
  if v_org = v_invite.headquarters_id or not exists (
    select 1 from public.organizations
    where id = v_invite.headquarters_id and service_status = 'active' and archived_at is null
  ) then raise exception 'invitation unavailable' using errcode = '22023'; end if;
  if exists (select 1 from public.franchise_links where revoked_at is null and
    (franchisee_id in (v_org,v_invite.headquarters_id) or headquarters_id = v_org)) then
    raise exception 'company already linked or nested network' using errcode = '23514';
  end if;
  insert into public.franchise_links(headquarters_id, franchisee_id, management_mode, invitation_id, accepted_by)
  values (v_invite.headquarters_id, v_org, v_invite.management_mode, v_invite.id, auth.uid())
  returning id into v_link;
  update public.franchise_invites set consumed_at = now() where id = v_invite.id;
  insert into public.tenant_admin_events(organization_id, actor_id, event_type, target_id, metadata)
  values
    (v_org,auth.uid(),'franchise_link_accepted',v_link,jsonb_build_object('mode',p_mode)),
    (v_invite.headquarters_id,auth.uid(),'franchise_link_accepted',v_link,jsonb_build_object('mode',p_mode));
  return v_link;
end;
$$;

create function public.cancel_franchise_invite(p_id uuid)
returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
begin
  if auth.uid() is null or not public.has_org_role(v_org, array['owner']::public.app_role[])
     or coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then
    raise exception 'company owner MFA required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('haccora-franchise-network', 0));
  update public.franchise_invites set cancelled_at = now()
    where id = p_id and headquarters_id = v_org and consumed_at is null and cancelled_at is null;
  if not found then raise exception 'invitation unavailable' using errcode = '42501'; end if;
  insert into public.tenant_admin_events(organization_id, actor_id, event_type, target_id)
  values(v_org,auth.uid(),'franchise_invite_cancelled',p_id);
  return p_id;
end;
$$;

create function public.revoke_franchise_link(p_id uuid)
returns uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_link public.franchise_links%rowtype;
begin
  if auth.uid() is null or not public.has_org_role(v_org, array['owner']::public.app_role[])
     or coalesce(auth.jwt()->>'aal','aal1') <> 'aal2' then
    raise exception 'company owner MFA required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('haccora-franchise-network', 0));
  update public.franchise_links set revoked_at = now(), revoked_by = auth.uid()
    where id = p_id and revoked_at is null and v_org in (headquarters_id,franchisee_id)
    returning * into v_link;
  if not found then raise exception 'link unavailable' using errcode = '42501'; end if;
  insert into public.tenant_admin_events(organization_id, actor_id, event_type, target_id)
  values(v_link.headquarters_id,auth.uid(),'franchise_link_revoked',p_id),
        (v_link.franchisee_id,auth.uid(),'franchise_link_revoked',p_id);
  return p_id;
end;
$$;

-- Head-office reporting is deliberately aggregate-only. No personal records,
-- credentials, documents, billing data or general child-company RLS grants.
create function public.get_my_business_network()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_org uuid := (public.get_my_context()->>'organization_id')::uuid;
  v_day date := (now() at time zone 'Europe/London')::date;
  v_start timestamptz := v_day::timestamp at time zone 'Europe/London';
  v_end timestamptz := (v_day + 1)::timestamp at time zone 'Europe/London';
  v_branches jsonb;
  v_franchisees jsonb;
  v_parent jsonb;
  v_invites jsonb;
begin
  if auth.uid() is null or not public.has_org_role(v_org,array['owner']::public.app_role[]) then
    raise exception 'company owner permission required' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'name',l.name,
    'open_checks',(select count(*) from public.checks c where c.organization_id=v_org and c.location_id=l.id and c.status <> 'completed' and c.created_at >= v_start and c.created_at < v_end),
    'temperature_exceptions',(select count(*) from public.temperature_logs t where t.organization_id=v_org and t.location_id=l.id and t.status in ('out_of_range','alert') and t.logged_at >= v_start and t.logged_at < v_end),
    'open_actions',(select count(*) from public.corrective_actions a where a.organization_id=v_org and a.location_id=l.id and a.status in ('open','in_progress'))
  ) order by l.name,l.id),'[]'::jsonb) into v_branches
  from public.locations l where l.organization_id=v_org and l.is_active;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',f.id,'name',o.name,'mode',f.management_mode,
    'service_status',case when o.service_status='active' and o.archived_at is null then 'active' else 'unavailable' end,
    'active_premises',case when o.service_status='active' and o.archived_at is null then
      (select count(*) from public.locations l where l.organization_id=o.id and l.is_active) end,
    'open_actions',case when o.service_status='active' and o.archived_at is null then
      (select count(*) from public.corrective_actions a where a.organization_id=o.id and a.status in ('open','in_progress')) end
  ) order by o.name,f.id),'[]'::jsonb) into v_franchisees
  from public.franchise_links f join public.organizations o on o.id=f.franchisee_id
  where f.headquarters_id=v_org and f.revoked_at is null;

  select jsonb_build_object('id',f.id,'name',o.name,'mode',f.management_mode) into v_parent
  from public.franchise_links f join public.organizations o on o.id=f.headquarters_id
  where f.franchisee_id=v_org and f.revoked_at is null;

  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'mode',i.management_mode,'expires_at',i.expires_at)
    order by i.created_at desc),'[]'::jsonb) into v_invites
  from public.franchise_invites i where i.headquarters_id=v_org and i.consumed_at is null
    and i.cancelled_at is null and i.expires_at > now();

  return jsonb_build_object('organization_id',v_org,'as_of',now(),'day',v_day,
    'branches',v_branches,'franchisees',v_franchisees,'headquarters',v_parent,'invites',v_invites);
end;
$$;

revoke all on function public.get_my_workspace_choices(), public.select_my_workspace(uuid,uuid),
  public.create_franchise_invite(text), public.accept_franchise_invite(uuid,text),
  public.cancel_franchise_invite(uuid), public.revoke_franchise_link(uuid),
  public.get_my_business_network() from public, anon;
grant execute on function public.get_my_workspace_choices(), public.select_my_workspace(uuid,uuid),
  public.create_franchise_invite(text), public.accept_franchise_invite(uuid,text),
  public.cancel_franchise_invite(uuid), public.revoke_franchise_link(uuid),
  public.get_my_business_network() to authenticated;
commit;
