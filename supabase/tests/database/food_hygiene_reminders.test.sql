begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('ba000000-0000-0000-0000-000000000001','renewal-owner@example.test','authenticated','authenticated'),
('ba000000-0000-0000-0000-000000000002','renewal-staff@example.test','authenticated','authenticated'),
('ba000000-0000-0000-0000-000000000003','renewal-other@example.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('bb000000-0000-0000-0000-000000000001','Renewal test company','renewal-test-company','ba000000-0000-0000-0000-000000000001',now(),'paid'),
('bb000000-0000-0000-0000-000000000002','Other renewal company','renewal-test-other','ba000000-0000-0000-0000-000000000003',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'renewal-test-%';
insert into public.organization_memberships(organization_id,user_id,role,status,accepted_at) values
('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000001','owner','active',now()),
('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','staff','active',now()),
('bb000000-0000-0000-0000-000000000002','ba000000-0000-0000-0000-000000000003','owner','active',now());
insert into public.notification_preferences(organization_id,user_id,expiry_alerts_enabled,critical_only,email_enabled,push_enabled) values
('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000001',true,false,true,false),
('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002',true,false,false,true),
('bb000000-0000-0000-0000-000000000002','ba000000-0000-0000-0000-000000000003',false,false,true,true)
on conflict (organization_id,user_id) do update set
  expiry_alerts_enabled=excluded.expiry_alerts_enabled,critical_only=excluded.critical_only,
  email_enabled=excluded.email_enabled,push_enabled=excluded.push_enabled;

select ok(not has_function_privilege('authenticated','public.queue_food_hygiene_reminders()','EXECUTE'),'users cannot generate arbitrary reminders');
select ok(not has_function_privilege('authenticated','public.food_hygiene_reminder_needed(uuid,uuid,text)','EXECUTE'),'users cannot probe another member status');
select ok(not has_function_privilege('anon','public.queue_food_hygiene_reminders()','EXECUTE'),'anonymous scheduler denied');
select ok(has_column_privilege('service_role','public.file_scan_jobs','status','SELECT'),'scheduler can verify scan status');
select ok(not has_column_privilege('anon','public.file_scan_jobs','status','SELECT'),'anonymous scan status remains private');

set local role service_role;
select ok(public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000001','in_app'),'owner receives missing evidence reminder');
select ok(public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','push'),'staff own missing evidence and push preference');
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','email'),'disabled channel respected');
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000003','in_app'),'cross-company recipient denied');
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000002','ba000000-0000-0000-0000-000000000003','in_app'),'expiry opt-out respected');
select lives_ok('select public.queue_food_hygiene_reminders()','scheduler enqueues privacy-preserving review reminders');
select is((select count(*) from public.notification_outbox where organization_id='bb000000-0000-0000-0000-000000000001' and template='food_hygiene_review'),4::bigint,'two enabled channels for each eligible recipient');
select is((select count(*) from public.notification_outbox where organization_id='bb000000-0000-0000-0000-000000000002' and template='food_hygiene_review'),0::bigint,'no reminders for opted-out company member');
select is(public.queue_food_hygiene_reminders(),0,'same UK day retries create no duplicates');
select ok(not exists(select 1 from public.notification_outbox where template='food_hygiene_review'
  and (payload ? 'members' or payload ? 'certificate_reference' or payload ? 'document_id')),'no certificate or staff details in notifications');
-- Exercise the dispatcher's actual in-app conflict target with a retry.
insert into public.alerts(organization_id,location_id,user_id,kind,severity,title,message,idempotency_key)
select organization_id,null,recipient_id,template,payload->>'severity',payload->>'title',payload->>'message','outbox:'||id
from public.notification_outbox cross join generate_series(1,2)
where template='food_hygiene_review' and channel='in_app'
on conflict(organization_id,idempotency_key) do nothing;
select is((select count(*) from public.alerts where kind='food_hygiene_review'
  and organization_id='bb000000-0000-0000-0000-000000000001'),2::bigint,'retry creates one in-app alert per eligible user');
reset role;
update public.notification_preferences set push_enabled=false
where organization_id='bb000000-0000-0000-0000-000000000001' and user_id='ba000000-0000-0000-0000-000000000002';
set local role service_role;
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','push'),'preference revocation suppresses queued delivery');
reset role;
-- Provision one reviewed source for the member who already has a queued reminder.
insert into public.documents(id,organization_id,user_id,subject_user_id,title,category,storage_path,sha256)
values ('bd000000-0000-0000-0000-000000000002','bb000000-0000-0000-0000-000000000001',
  'ba000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002',
  'Reviewed training fixture','training','training/renewal-fixture.pdf',repeat('a',64));
update public.file_scan_jobs set status='clean' where document_id='bd000000-0000-0000-0000-000000000002';
insert into public.food_hygiene_qualifications(organization_id,membership_id,subject_user_id,document_id,
  source_sha256,qualification_level,qualification_title,provider,certificate_reference,completed_on,renewal_due_on,verified_by)
select m.organization_id,m.id,m.user_id,'bd000000-0000-0000-0000-000000000002',repeat('a',64),2,
  'Food hygiene','Test provider','RENEW-2',current_date-30,current_date+365,'ba000000-0000-0000-0000-000000000001'
from public.organization_memberships m where m.organization_id='bb000000-0000-0000-0000-000000000001'
  and m.user_id='ba000000-0000-0000-0000-000000000002';

set local role service_role;
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','in_app'),
  'renewal suppresses the staff reminder even while another member has missing evidence');
update public.food_hygiene_qualifications set provider_expires_on=(now() at time zone 'Europe/London')::date+30
where document_id='bd000000-0000-0000-0000-000000000002';
select ok(public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','in_app'),
  'provider expiry at 30 UK days prompts review ahead of the business refresher');
update public.food_hygiene_qualifications set provider_expires_on=(now() at time zone 'Europe/London')::date+31
where document_id='bd000000-0000-0000-0000-000000000002';
select ok(not public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','in_app'),
  'provider expiry at 31 UK days is outside the reminder window');
reset role;
update public.file_scan_jobs set status='failed' where document_id='bd000000-0000-0000-0000-000000000002';
set local role service_role;
select ok(public.food_hygiene_reminder_needed('bb000000-0000-0000-0000-000000000001','ba000000-0000-0000-0000-000000000002','in_app'),
  'a source losing its clean scan requires review even with current dates');
reset role;
select * from finish();
rollback;
