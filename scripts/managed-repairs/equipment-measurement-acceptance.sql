-- Disposable database acceptance only. Never run against live customer records.
begin;
do $disposable$
begin
  if current_setting('haccora.disposable_repair_test',true) is distinct from 'yes' then
    raise exception 'Disposable asset acceptance opt-in required';
  end if;
end $disposable$;
select no_plan();

insert into auth.users(id,email,aud,role) values
('ae100000-0000-4000-8000-000000000001','asset-owner-a@example.invalid','authenticated','authenticated'),
('ae100000-0000-4000-8000-000000000002','asset-staff-a@example.invalid','authenticated','authenticated'),
('ae100000-0000-4000-8000-000000000003','asset-owner-b@example.invalid','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('ae200000-0000-4000-8000-000000000001','Asset test A','asset-test-a','ae100000-0000-4000-8000-000000000001',now(),'paid'),
('ae200000-0000-4000-8000-000000000002','Asset test B','asset-test-b','ae100000-0000-4000-8000-000000000003',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency,location_limit)
select id,'complete','active',5,'gbp',5 from public.organizations where slug in ('asset-test-a','asset-test-b');
insert into public.locations(id,organization_id,name) values
('ae300000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','Kitchen A'),
('ae300000-0000-4000-8000-000000000002','ae200000-0000-4000-8000-000000000001','Kitchen A2'),
('ae300000-0000-4000-8000-000000000003','ae200000-0000-4000-8000-000000000002','Kitchen B');
insert into public.organization_memberships(organization_id,user_id,role,status,default_location_id,accepted_at) values
('ae200000-0000-4000-8000-000000000001','ae100000-0000-4000-8000-000000000001','owner','active','ae300000-0000-4000-8000-000000000001',now()),
('ae200000-0000-4000-8000-000000000001','ae100000-0000-4000-8000-000000000002','staff','active','ae300000-0000-4000-8000-000000000001',now()),
('ae200000-0000-4000-8000-000000000002','ae100000-0000-4000-8000-000000000003','owner','active','ae300000-0000-4000-8000-000000000003',now());
update public.profiles p set current_organization_id=m.organization_id,current_location_id=m.default_location_id
from public.organization_memberships m where p.id=m.user_id
  and m.user_id::text like 'ae100000-%';
insert into public.assets(id,organization_id,location_id,asset_code,name,category,created_by) values
('ae400000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','TEST-FRIDGE-A','Fridge A','fridge','ae100000-0000-4000-8000-000000000001'),
('ae400000-0000-4000-8000-000000000002','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000002','TEST-FRIDGE-B','Fridge B','fridge','ae100000-0000-4000-8000-000000000001'),
('ae400000-0000-4000-8000-000000000003','ae200000-0000-4000-8000-000000000002','ae300000-0000-4000-8000-000000000003','TEST-FREEZER-C','Freezer C','freezer','ae100000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select throws_ok($$insert into public.asset_check_schedules(id,organization_id,location_id,asset_id,name,measured_unit,minimum_value,maximum_value,event_type,frequency_days,next_due_at,created_by) values('ae800000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','No unit',null,0,5,'inspection',7,now()+interval '1 day','ae100000-0000-4000-8000-000000000001')$$,'22023','invalid scheduled measurement definition','bounded schedule needs a unit');
select throws_ok($$insert into public.asset_check_schedules(id,organization_id,location_id,asset_id,name,measured_unit,minimum_value,maximum_value,event_type,frequency_days,next_due_at,created_by) values('ae800000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','Bad numeric','C',null,'NaN'::numeric,'inspection',7,now()+interval '1 day','ae100000-0000-4000-8000-000000000001')$$,'22023','invalid scheduled measurement definition','nonfinite schedule denied');
select lives_ok($$insert into public.asset_check_schedules(id,organization_id,location_id,asset_id,name,measured_unit,minimum_value,maximum_value,event_type,frequency_days,next_due_at,created_by) values('ae800000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','Test scheduled temperature','C',0,5,'inspection',7,now()+interval '1 day','ae100000-0000-4000-8000-000000000001')$$,'valid schedule');
select throws_ok($$insert into public.asset_events(organization_id,location_id,asset_id,title,event_type,outcome,schedule_id,measured_value,measured_unit,corrective_action,recorded_by) values('ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','Measurement test','inspection','pass','ae800000-0000-4000-8000-000000000001',3,'F',null,'ae100000-0000-4000-8000-000000000001')$$,'22023','scheduled measurement unit mismatch','same number in incorrect unit denied');
select lives_ok($$insert into public.asset_events(organization_id,location_id,asset_id,title,event_type,outcome,schedule_id,measured_value,measured_unit,corrective_action,recorded_by) values('ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','Measurement test','inspection','pass','ae800000-0000-4000-8000-000000000001',3,'C',null,'ae100000-0000-4000-8000-000000000001')$$,'actual reading in scheduled unit accepted');
select lives_ok($$insert into public.asset_events(organization_id,location_id,asset_id,title,event_type,outcome,schedule_id,measured_value,measured_unit,corrective_action,recorded_by) values('ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','ae400000-0000-4000-8000-000000000001','Measurement test','inspection','pass','ae800000-0000-4000-8000-000000000001',8,'C','Escalated test deviation','ae100000-0000-4000-8000-000000000001')$$,'out-of-range evidence retained as failure');
select is((select count(*) from public.asset_events where schedule_id='ae800000-0000-4000-8000-000000000001' and outcome='fail'),1::bigint,'existing automatic failure stays active');
select is((select count(*) from public.asset_events where schedule_id='ae800000-0000-4000-8000-000000000001'),2::bigint,'denied event did not persist');
reset role;
select * from finish();
rollback;

