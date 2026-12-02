begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('fa000000-0000-0000-0000-000000000001','hq-owner@network.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000002','franchise-owner@network.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000003','unrelated-owner@network.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000004','branch-staff@network.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('fb000000-0000-0000-0000-000000000001','Network HQ','network-test-hq','fa000000-0000-0000-0000-000000000001',now(),'paid'),
('fb000000-0000-0000-0000-000000000002','Network franchise','network-test-franchise','fa000000-0000-0000-0000-000000000002',now(),'paid'),
('fb000000-0000-0000-0000-000000000003','Network outsider','network-test-outsider','fa000000-0000-0000-0000-000000000003',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency,location_limit)
select id,'complete','active',5,'gbp',5 from public.organizations where slug like 'network-test-%';
insert into public.locations(id,organization_id,name) values
('fc000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','HQ kitchen'),
('fc000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','HQ second kitchen'),
('fc000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000002','Franchise kitchen'),
('fc000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000003','Unrelated kitchen');
insert into public.organization_memberships(organization_id,user_id,role,status,default_location_id,accepted_at) values
('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','owner','active','fc000000-0000-0000-0000-000000000001',now()),
('fb000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000002','owner','active','fc000000-0000-0000-0000-000000000003',now()),
('fb000000-0000-0000-0000-000000000003','fa000000-0000-0000-0000-000000000003','owner','active','fc000000-0000-0000-0000-000000000004',now()),
('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000004','staff','active','fc000000-0000-0000-0000-000000000001',now());
update public.profiles p set current_organization_id=m.organization_id,current_location_id=m.default_location_id
from public.organization_memberships m where p.id=m.user_id and m.user_id::text like 'fa000000-%';

select ok((select relrowsecurity from pg_class where oid='public.franchise_links'::regclass),'links protected by RLS');
select ok(not has_table_privilege('authenticated','public.franchise_invites','SELECT'),'invitation codes are private');
select ok(not has_table_privilege('authenticated','public.franchise_links','INSERT'),'no direct link creation');
select ok(not has_function_privilege('anon','public.get_my_business_network()','EXECUTE'),'anonymous network summary denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}',true);
select throws_ok($$select public.create_franchise_invite('managed')$$,'42501','company owner MFA required','MFA required for delegation');
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is((select count(*) from public.get_my_workspace_choices()),2::bigint,'HQ owner can choose both company kitchens');
select lives_ok($$select public.select_my_workspace('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002')$$,'owner switches own branch');
select throws_ok($$select public.select_my_workspace('fb000000-0000-0000-0000-000000000002','fc000000-0000-0000-0000-000000000003')$$,'42501','workspace not permitted','unrelated company cannot be entered');
select is(jsonb_array_length(public.get_my_business_network()->'branches'),2,'branch dashboard lists own sites');
select set_config('test.franchise_code',public.create_franchise_invite('managed')->>'code',true);
select is(jsonb_array_length(public.get_my_business_network()->'franchisees'),0,'pending invite shares no franchisee summary');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}',true);
select throws_ok($$select public.accept_franchise_invite(current_setting('test.franchise_code')::uuid,'independent')$$,'22023','invitation unavailable or mode does not match','owner must accept the correct mode');
select set_config('test.franchise_link',public.accept_franchise_invite(current_setting('test.franchise_code')::uuid,'managed')::text,true);
select is(public.get_my_business_network()->'headquarters'->>'mode','managed','franchise owner sees approved head office');
select throws_ok($$select public.accept_franchise_invite(current_setting('test.franchise_code')::uuid,'managed')$$,'22023','invitation unavailable or mode does not match','code is single-use');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is(jsonb_array_length(public.get_my_business_network()->'franchisees'),1,'head office receives consented summary');
select is((public.get_my_business_network()->'franchisees'->0->>'active_premises')::int,1,'linked branch count is accurate');
select is((select count(*) from public.locations where organization_id='fb000000-0000-0000-0000-000000000002'),0::bigint,'link does not confer raw franchisee RLS access');
select is((select count(*) from public.get_my_workspace_choices()),2::bigint,'link does not grant operational membership');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000003","role":"authenticated","aal":"aal2"}',true);
select is(jsonb_array_length(public.get_my_business_network()->'franchisees'),0,'unrelated owner cannot see network');
select throws_ok($$select public.revoke_franchise_link(current_setting('test.franchise_link')::uuid)$$,'42501','link unavailable','unrelated owner cannot revoke relationship');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000004","role":"authenticated","aal":"aal2"}',true);
select is((select count(*) from public.get_my_workspace_choices()),1::bigint,'staff switcher lists assigned kitchen');
select throws_ok($$select public.get_my_business_network()$$,'42501','company owner permission required','staff cannot see head office summary');
select throws_ok($$select public.select_my_workspace('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002')$$,'42501','workspace not permitted','staff cannot use switch RPC for another branch');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}',true);
select lives_ok($$select public.revoke_franchise_link(current_setting('test.franchise_link')::uuid)$$,'franchisee owner can revoke sharing');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"fa000000-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is(jsonb_array_length(public.get_my_business_network()->'franchisees'),0,'revoked relationship no longer shares summary');
reset role;
select is((select count(*) from public.tenant_admin_events where target_id=current_setting('test.franchise_link')::uuid and event_type='franchise_link_revoked'),2::bigint,'both companies have revocation audit events');
select * from finish();
rollback;
