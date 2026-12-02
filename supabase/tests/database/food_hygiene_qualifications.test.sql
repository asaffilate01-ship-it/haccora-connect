begin;
select no_plan();
insert into auth.users(id,email,aud,role) values
('da000000-0000-0000-0000-000000000001','hygiene-owner@example.test','authenticated','authenticated'),
('da000000-0000-0000-0000-000000000002','hygiene-staff@example.test','authenticated','authenticated'),
('da000000-0000-0000-0000-000000000003','hygiene-outsider@example.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('db000000-0000-0000-0000-000000000001','Hygiene test company','hygiene-test-company','da000000-0000-0000-0000-000000000001',now(),'paid'),
('db000000-0000-0000-0000-000000000002','Hygiene other company','hygiene-test-other','da000000-0000-0000-0000-000000000003',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'hygiene-test-%';
insert into public.organization_memberships(id,organization_id,user_id,role,status,accepted_at) values
('dc000000-0000-0000-0000-000000000001','db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000001','owner','active',now()),
('dc000000-0000-0000-0000-000000000002','db000000-0000-0000-0000-000000000001','da000000-0000-0000-0000-000000000002','staff','active',now()),
('dc000000-0000-0000-0000-000000000003','db000000-0000-0000-0000-000000000002','da000000-0000-0000-0000-000000000003','owner','active',now());
update public.profiles p set current_organization_id=m.organization_id
from public.organization_memberships m where p.id=m.user_id and m.user_id::text like 'da000000-%';
select ok((select relrowsecurity from pg_class where oid='public.food_hygiene_qualifications'::regclass),'qualification ledger has RLS');
select ok(not has_table_privilege('authenticated','public.food_hygiene_qualifications','INSERT'),'no direct verification');
select ok(not has_table_privilege('authenticated','public.food_hygiene_qualifications','UPDATE'),'no direct history rewrite');
select ok(not has_function_privilege('anon','public.get_my_food_hygiene_register()','EXECUTE'),'anonymous register denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','da000000-0000-0000-0000-000000000001',true);
select is(jsonb_array_length(public.get_my_food_hygiene_register()->'members'),2,'owner sees all own active members, including missing records');
select is((select count(*) from jsonb_array_elements(public.get_my_food_hygiene_register()->'members') m where m->>'status'='missing'),2::bigint,'missing certificates are identified');
select throws_ok($$select public.record_food_hygiene_qualification('dc000000-0000-0000-0000-000000000002',gen_random_uuid(),1,'Food hygiene','Provider','Cert 1',current_date,null,current_date+365)$$,'22023','invalid qualification details','level one is below business minimum');
select throws_ok($$select public.record_food_hygiene_qualification('dc000000-0000-0000-0000-000000000003',gen_random_uuid(),2,'Food hygiene','Provider','Cert 1',current_date,null,current_date+365)$$,'42501','member unavailable','cross-company verification denied');
select throws_ok($$select public.record_food_hygiene_qualification('dc000000-0000-0000-0000-000000000002',gen_random_uuid(),2,'Food hygiene','Provider','Cert 1',current_date,null,current_date+365)$$,'22023','reviewed training source required','missing document cannot verify a certificate');

select set_config('request.jwt.claim.sub','da000000-0000-0000-0000-000000000002',true);
select is(jsonb_array_length(public.get_my_food_hygiene_register()->'members'),1,'staff sees own status only');
select is(public.get_my_food_hygiene_register()->>'can_verify','false','staff cannot verify');
select throws_ok($$select public.record_food_hygiene_qualification('dc000000-0000-0000-0000-000000000002',gen_random_uuid(),2,'Food hygiene','Provider','Cert 1',current_date,null,current_date+365)$$,'42501','qualification verifier permission required','staff cannot self certify');
select set_config('request.jwt.claim.sub','da000000-0000-0000-0000-000000000003',true);
select is(jsonb_array_length(public.get_my_food_hygiene_register()->'members'),1,'unrelated company cannot enumerate other roster');
select throws_ok($$select public.revoke_food_hygiene_qualification(gen_random_uuid(),'Invalid certificate')$$,'42501','qualification unavailable','unrelated record cannot be revoked');
reset role;
select * from finish();
rollback;
