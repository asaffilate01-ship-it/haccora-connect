begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('fa000000-0000-0000-0000-000000000001','po-owner@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000002','po-staff@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000003','po-chef@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000004','po-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('fb000000-0000-0000-0000-000000000001','Procurement company','po-test-company','fa000000-0000-0000-0000-000000000001',now(),'paid'),
('fb000000-0000-0000-0000-000000000002','Other procurement company','po-test-other','fa000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'po-test-%';
insert into public.locations(id,organization_id,name) values
('fc000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','Kitchen A'),
('fc000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','Kitchen B'),
('fc000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000002','Other kitchen');
insert into public.organization_memberships(organization_id,user_id,role,status,default_location_id,accepted_at) values
('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','owner','active','fc000000-0000-0000-0000-000000000001',now()),
('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000002','staff','active','fc000000-0000-0000-0000-000000000001',now()),
('fb000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000003','chef','active','fc000000-0000-0000-0000-000000000002',now()),
('fb000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000004','owner','active','fc000000-0000-0000-0000-000000000003',now());
update public.profiles p set current_organization_id=m.organization_id,current_location_id=m.default_location_id
from public.organization_memberships m where p.id=m.user_id and m.user_id::text like 'fa000000-%';
update public.organizations set access_approval_type='trial',access_approved_at=now()-interval '1 day' where slug='po-test-company';
update public.subscriptions set status='trialing',trial_ends_at=now()+interval '1 month' where organization_id='fb000000-0000-0000-0000-000000000001';
insert into public.notification_preferences(user_id,organization_id,email_enabled,critical_only)
values('fa000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001',true,false)
on conflict (user_id,organization_id) do update set email_enabled=true,critical_only=false;
select ok(not has_function_privilege('authenticated','public.enqueue_trial_tips()','EXECUTE'),'cannot enqueue as user');
select ok(not has_function_privilege('authenticated','public.eligible_trial_tips()','EXECUTE'),'private membership list');
set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select ok(not public.my_trial_tips('fb000000-0000-0000-0000-000000000001',auth.uid()),'off by default');
select ok(public.my_trial_tips('fb000000-0000-0000-0000-000000000001',auth.uid(),true),'own active trial consent');
select throws_ok($$select public.my_trial_tips('fb000000-0000-0000-0000-000000000002',auth.uid(),true)$$,'42501','Active first week and email preferences required','other organisation denied');
reset role;
select is(public.enqueue_trial_tips(),case when extract(hour from now() at time zone 'Europe/London') between 9 and 17 then 1 else 0 end,'one eligible job in UK working hours only');
select is(public.enqueue_trial_tips(),0,'scheduler retry is idempotent');
update public.notification_outbox set status='processing' where template='uk_trial_tip' and recipient_id='fa000000-0000-0000-0000-000000000001';
select is((select count(*) from public.notification_outbox where template='uk_trial_tip' and public.check_trial_tip(id,recipient_id,organization_id) is not null),
 case when extract(hour from now() at time zone 'Europe/London') between 9 and 17 then 1::bigint else 0::bigint end,'claimed job must match current day and consent');
set local role authenticated;
select ok(not public.my_trial_tips('fb000000-0000-0000-0000-000000000001',auth.uid(),false),'withdrawal');
reset role;
select is((select count(*) from public.eligible_trial_tips() where recipient='fa000000-0000-0000-0000-000000000001'),0::bigint,'withdrawn recipient never eligible');
select is((select count(*) from public.notification_outbox where template='uk_trial_tip' and public.check_trial_tip(id,recipient_id,organization_id) is not null),0::bigint,'withdrawal suppresses even claimed email');
select * from finish();
rollback;
