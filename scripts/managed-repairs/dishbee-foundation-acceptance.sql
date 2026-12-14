-- Disposable pre-repair schema clone ONLY, after foundation candidate.
-- Run via pgTAP/pg_prove. Requires explicit disposable-session opt-in.
begin;
do $$
begin
  if current_setting('haccora.disposable_repair_test',true) is distinct from 'yes' then
    raise exception 'Disposable repair acceptance opt-in required';
  end if;
end $$;
select no_plan();

insert into auth.users(id,email,aud,role) values
('da100000-0000-4000-8000-000000000001','repair-owner-a@example.invalid','authenticated','authenticated'),
('da100000-0000-4000-8000-000000000002','repair-owner-b@example.invalid','authenticated','authenticated'),
('da100000-0000-4000-8000-000000000003','repair-staff-a@example.invalid','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('da200000-0000-4000-8000-000000000001','Disposable A','repair-test-a','da100000-0000-4000-8000-000000000001',now(),'paid'),
('da200000-0000-4000-8000-000000000002','Disposable B','repair-test-b','da100000-0000-4000-8000-000000000002',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency,location_limit)
select id,'complete','active',5,'gbp',5 from public.organizations where slug in ('repair-test-a','repair-test-b');
insert into public.locations(id,organization_id,name) values
('da300000-0000-4000-8000-000000000001','da200000-0000-4000-8000-000000000001','Kitchen A'),
('da300000-0000-4000-8000-000000000002','da200000-0000-4000-8000-000000000002','Kitchen B');
insert into public.organization_memberships(organization_id,user_id,role,status,default_location_id,accepted_at) values
('da200000-0000-4000-8000-000000000001','da100000-0000-4000-8000-000000000001','owner','active','da300000-0000-4000-8000-000000000001',now()),
('da200000-0000-4000-8000-000000000002','da100000-0000-4000-8000-000000000002','owner','active','da300000-0000-4000-8000-000000000002',now()),
('da200000-0000-4000-8000-000000000001','da100000-0000-4000-8000-000000000003','staff','active','da300000-0000-4000-8000-000000000001',now());
update public.profiles p set current_organization_id=m.organization_id,current_location_id=m.default_location_id
from public.organization_memberships m where p.id=m.user_id
  and m.user_id in ('da100000-0000-4000-8000-000000000001','da100000-0000-4000-8000-000000000002','da100000-0000-4000-8000-000000000003');

insert into public.dishbee_runtime_connections(id,organization_id,dishbee_tenant_id,token_hash,actor_user_id,status,last_error)
values ('da400000-0000-4000-8000-000000000001','da200000-0000-4000-8000-000000000001',
'da500000-0000-4000-8000-000000000001',repeat('a',64),'da100000-0000-4000-8000-000000000001','testing','synthetic private provider diagnostic');
insert into public.dishbee_runtime_locations(connection_id,organization_id,dishbee_location_id,haccora_location_id)
values ('da400000-0000-4000-8000-000000000001','da200000-0000-4000-8000-000000000001',
'da600000-0000-4000-8000-000000000001','da300000-0000-4000-8000-000000000001');

select ok(not has_column_privilege('authenticated','public.dishbee_runtime_connections','token_hash','SELECT'),'hash is private');
select ok(not has_table_privilege('authenticated','public.dishbee_runtime_events','SELECT'),'raw event payloads are private');
select ok(not has_function_privilege('anon','public.get_my_dishbee_runtime(uuid)','EXECUTE'),'anonymous status denied');
select ok(not has_function_privilege('authenticated','public.configure_my_dishbee_runtime(uuid,uuid,text,jsonb,text)','EXECUTE'),'setup disabled');
select ok(not has_function_privilege('authenticated','public.platform_configure_dishbee_runtime(uuid,uuid,text,uuid,jsonb,text)','EXECUTE'),'platform setup disabled');
select ok(not has_function_privilege('authenticated','public.platform_map_dishbee_entity(uuid,text,text,text,uuid,jsonb)','EXECUTE'),'mapping changes disabled');

set local role authenticated;
select set_config('request.jwt.claim.sub','da100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"da100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is(public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')->>'status','testing','owner sees scoped status');
select is(public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')->>'setupAvailable','false','owner cannot activate during foundation repair');
select is(public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')->>'lastError','Delivery issue reported','raw provider error redacted');
select is(jsonb_array_length(public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')->'locations'),1,'own mapping visible');
select throws_ok($$select public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000002')$$,'42501','forbidden','other tenant denied');
select set_config('request.jwt.claim.sub','da100000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"da100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select is(public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000002'),'{"setupAvailable":false}'::jsonb,'own unconfigured tenant explicitly read-only');
select throws_ok($$select public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')$$,'42501','forbidden','unrelated owner cannot see connection');
select set_config('request.jwt.claim.sub','da100000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"da100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
select throws_ok($$select public.get_my_dishbee_runtime('da200000-0000-4000-8000-000000000001')$$,'42501','forbidden','staff status denied');
reset role;
select * from finish();
rollback;
