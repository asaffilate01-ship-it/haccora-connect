begin;
select plan(10);
select ok(has_column_privilege('authenticated', 'public.corrective_actions', 'description', 'UPDATE'), 'ordinary edits available');
select ok(not has_column_privilege('authenticated', 'public.corrective_actions', 'status', 'UPDATE'), 'status changes use the audited transition');
select ok(not has_column_privilege('authenticated', 'public.corrective_actions', 'evidence', 'UPDATE'), 'recorded evidence uses the transition');
select ok(not has_column_privilege('authenticated', 'public.corrective_actions', 'verified_by', 'UPDATE'), 'verification identity is server owned');
select ok(has_function_privilege('authenticated', 'public.transition_corrective_action(uuid,text,text,jsonb)', 'EXECUTE'), 'authenticated workflow available');
select ok(not has_function_privilege('anon', 'public.transition_corrective_action(uuid,text,text,jsonb)', 'EXECUTE'), 'anonymous transition unavailable');
insert into auth.users (id, email, aud, role) values
  ('10000000-0000-0000-0000-000000000001','actions-owner@example.test','authenticated','authenticated'),
  ('10000000-0000-0000-0000-000000000002','actions-staff@example.test','authenticated','authenticated');
insert into public.organizations (id,name,slug,created_by,access_approved_at,access_approval_type)
values ('a0000000-0000-0000-0000-000000000001','Action tests','action-tests','10000000-0000-0000-0000-000000000001',now(),'paid');
insert into public.subscriptions (organization_id,plan,status,seats,currency)
values ('a0000000-0000-0000-0000-000000000001','complete','active',5,'gbp');
insert into public.organization_memberships (organization_id,user_id,role,status,accepted_at) values
 ('a0000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','owner','active',now()),
 ('a0000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','staff','active',now());
insert into public.corrective_actions (id,organization_id,location_id,description,created_by,source_table,source_id) values
 ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',null,'Test queue','10000000-0000-0000-0000-000000000001','checks',gen_random_uuid());
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.transition_corrective_action('b0000000-0000-0000-0000-000000000001','in_progress')$$,'42501','forbidden','unassigned action is read only for staff');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select lives_ok($$select public.transition_corrective_action('b0000000-0000-0000-0000-000000000001','in_progress')$$,'manager starts unassigned work');
select is((select status from public.corrective_actions where id='b0000000-0000-0000-0000-000000000001'),'in_progress','confirmed status is persisted');
select is((select count(*) from public.corrective_action_events where action_id='b0000000-0000-0000-0000-000000000001' and event_type='started'),1::bigint,'one start event is recorded');
select * from finish();
rollback;
