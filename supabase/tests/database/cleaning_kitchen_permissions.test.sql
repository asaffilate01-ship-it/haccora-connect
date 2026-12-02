begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('ea000000-0000-0000-0000-000000000001','cleaning-owner@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000002','cleaning-staff@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000003','cleaning-chef@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000004','cleaning-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('eb000000-0000-0000-0000-000000000001','Cleaning company','cleaning-test-company','ea000000-0000-0000-0000-000000000001',now(),'paid'),
('eb000000-0000-0000-0000-000000000002','Other cleaning company','cleaning-test-other','ea000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'cleaning-test-%';
insert into public.locations(id,organization_id,name) values
('ec000000-0000-0000-0000-000000000001','eb000000-0000-0000-0000-000000000001','Kitchen A'),
('ec000000-0000-0000-0000-000000000002','eb000000-0000-0000-0000-000000000001','Kitchen B'),
('ec000000-0000-0000-0000-000000000003','eb000000-0000-0000-0000-000000000002','Other kitchen');
insert into public.organization_memberships(organization_id,user_id,role,status,default_location_id,accepted_at) values
('eb000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','owner','active','ec000000-0000-0000-0000-000000000001',now()),
('eb000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000002','staff','active','ec000000-0000-0000-0000-000000000001',now()),
('eb000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000003','chef','active','ec000000-0000-0000-0000-000000000002',now()),
('eb000000-0000-0000-0000-000000000002','ea000000-0000-0000-0000-000000000004','owner','active','ec000000-0000-0000-0000-000000000003',now());
update public.profiles p set current_organization_id=m.organization_id,current_location_id=m.default_location_id
from public.organization_memberships m where p.id=m.user_id and m.user_id::text like 'ea000000-%';
insert into public.cleaning_tasks(id,organization_id,location_id,area,instruction,created_by) values
('ed000000-0000-0000-0000-000000000001','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','Bench A','Clean and disinfect','ea000000-0000-0000-0000-000000000001'),
('ed000000-0000-0000-0000-000000000002','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002','Bench B','Clean and disinfect','ea000000-0000-0000-0000-000000000001'),
('ed000000-0000-0000-0000-000000000003','eb000000-0000-0000-0000-000000000001',null,'Shared method','Clean and disinfect','ea000000-0000-0000-0000-000000000001'),
('ed000000-0000-0000-0000-000000000004','eb000000-0000-0000-0000-000000000002','ec000000-0000-0000-0000-000000000003','Other method','Clean and disinfect','ea000000-0000-0000-0000-000000000004');
insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values ('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002','ed000000-0000-0000-0000-000000000002','Bench B','ea000000-0000-0000-0000-000000000003');

select ok(not has_function_privilege('anon','public.cleaning_member_site_access(uuid,uuid,boolean)','EXECUTE'),'anonymous cannot use site helper');
select ok(not has_column_privilege('authenticated','public.cleaning_tasks','location_id','UPDATE'),'task site is immutable to clients');
select ok(not has_table_privilege('authenticated','public.cleaning_tasks','DELETE'),'configured methods cannot be deleted');
select ok(not has_table_privilege('authenticated','public.cleaning_completions','UPDATE'),'completion history stays immutable');

set local role authenticated;
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000002',true);
select is((select count(*) from public.cleaning_tasks),2::bigint,'staff sees assigned kitchen and shared methods only');
select is((select count(*) from public.cleaning_completions),0::bigint,'staff cannot read other kitchen result');
select ok(not public.cleaning_member_site_access('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002',false),'staff cannot access another kitchen');
select lives_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by,result,notes)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000003','Shared method','ea000000-0000-0000-0000-000000000002','recleaned','Recleaned using approved method')$$,'staff records shared method at own site');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000002','Bench B','ea000000-0000-0000-0000-000000000002')$$,'42501',null,'cannot attach another kitchen task');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by,result)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001','Bench A','ea000000-0000-0000-0000-000000000002','issue_reported')$$,'42501',null,'issue requires evidence note');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values('eb000000-0000-0000-0000-000000000001',null,'ed000000-0000-0000-0000-000000000003','Shared method','ea000000-0000-0000-0000-000000000002')$$,'42501',null,'shared method still requires a completion site');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001','Wrong area','ea000000-0000-0000-0000-000000000002')$$,'42501',null,'task snapshot must match source');

reset role;
update public.profiles set current_location_id='ec000000-0000-0000-0000-000000000002'
where id='ea000000-0000-0000-0000-000000000002';
set local role authenticated;
select is((select count(*) from public.cleaning_completions where location_id='ec000000-0000-0000-0000-000000000002'),0::bigint,'mutable profile context cannot grant branch access');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002','ed000000-0000-0000-0000-000000000002','Bench B','ea000000-0000-0000-0000-000000000002')$$,'42501',null,'forged profile cannot write another site');

select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000003',true);
select is((select count(*) from public.cleaning_tasks),2::bigint,'chef also has assigned-site access only');
select is((select count(*) from public.cleaning_completions),1::bigint,'chef sees own kitchen records');
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000001',true);
select is((select count(*) from public.cleaning_tasks),3::bigint,'owner oversees both kitchens and shared method');
select is((select count(*) from public.cleaning_completions),2::bigint,'owner can review company-wide history');
select throws_ok($$insert into public.cleaning_completions(organization_id,location_id,task_id,task_area_snapshot,completed_by)
values('eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002','ed000000-0000-0000-0000-000000000001','Bench A','ea000000-0000-0000-0000-000000000001')$$,'42501',null,'owner cannot misattribute a task to another kitchen');
select lives_ok($$update public.cleaning_tasks set active=false where id='ed000000-0000-0000-0000-000000000001'$$,'owner can retire a method without deleting history');
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000004',true);
select is((select count(*) from public.cleaning_tasks),1::bigint,'other company remains isolated');
reset role;
select * from finish();
rollback;
