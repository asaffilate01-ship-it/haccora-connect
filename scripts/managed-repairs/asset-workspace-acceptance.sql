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
insert into public.stock_items(id,organization_id,location_id,name,qty,par,unit,created_by) values
('ae500000-0000-4000-8000-000000000001','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000001','Milk',12,10,'litres','ae100000-0000-4000-8000-000000000001'),
('ae500000-0000-4000-8000-000000000002','ae200000-0000-4000-8000-000000000001','ae300000-0000-4000-8000-000000000002','Other site milk',8,8,'litres','ae100000-0000-4000-8000-000000000001');
select ok(not has_function_privilege('anon','public.get_asset_workspace(uuid)','EXECUTE'),'anonymous workspace denied');
select ok(not has_table_privilege('authenticated','public.asset_day_checks','UPDATE'),'daily phase history immutable');
set local role authenticated;
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select is(jsonb_array_length(public.get_asset_workspace('ae400000-0000-4000-8000-000000000001')->'links'),0,'unconfigured asset explicitly empty');
select set_config('test.expected_link',public.link_asset_workspace_item('ae400000-0000-4000-8000-000000000001','expected','ae500000-0000-4000-8000-000000000001',5)::text,true);
select throws_ok($$select public.link_asset_workspace_item('ae400000-0000-4000-8000-000000000001','expected','ae500000-0000-4000-8000-000000000002',2)$$,'42501',null,'cannot link another site stock');
select throws_ok($$select public.get_asset_workspace('ae400000-0000-4000-8000-000000000002')$$,'42501','asset workspace unavailable','owner must switch premises');
select set_config('test.contents_link',public.create_asset_contents('ae400000-0000-4000-8000-000000000001','Milk',4,'litres',current_date+2,'LOT-1')::text,true);
select lives_ok($$select public.create_asset_cleaning_method('ae400000-0000-4000-8000-000000000001','Fridge A seals','Follow approved site method','daily',null,null)$$,'create actual cleaning schedule record and assignment');
select is(jsonb_array_length(public.get_asset_workspace('ae400000-0000-4000-8000-000000000001')->'links'),3,'expected, actual lot and cleaning remain separate');
select is((select qty from public.stock_items where id='ae500000-0000-4000-8000-000000000001'),12::numeric,'no duplicate stock balance');
select set_config('test.manual_scan',(public.record_asset_scan((select qr_token from public.assets where id='ae400000-0000-4000-8000-000000000001'),'manual_token')->>'scan_session_id'),true);
select throws_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.manual_scan')::uuid,'opening','pass',3,'Observed good condition',null)$$,'42501','fresh camera scan required','manual token is not camera evidence');
select set_config('test.camera_scan',(public.record_asset_scan((select qr_token from public.assets where id='ae400000-0000-4000-8000-000000000001'),'web_camera')->>'scan_session_id'),true);
select throws_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.camera_scan')::uuid,'opening','pass',null,'Observed good condition',null)$$,'22023','actual temperature reading required','cold asset requires actual reading');
select lives_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.camera_scan')::uuid,'opening','pass',3,'Observed good condition',null)$$,'opening record linked to scan');
select throws_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.camera_scan')::uuid,'closing','pass',3,'Observed good condition',null)$$,'23505',null,'cannot reuse same scan as closing check');
select set_config('test.closing_scan',(public.record_asset_scan((select qr_token from public.assets where id='ae400000-0000-4000-8000-000000000001'),'web_camera')->>'scan_session_id'),true);
select throws_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.closing_scan')::uuid,'closing','fail',9,'Recorded deviation',null)$$,'22023','invalid equipment check','failure requires corrective action');
select lives_ok($$select public.record_asset_day_check('ae400000-0000-4000-8000-000000000001',current_setting('test.closing_scan')::uuid,'closing','fail',9,'Recorded deviation','Escalated to manager')$$,'closing failure retained');
select is(jsonb_array_length(public.get_asset_workspace('ae400000-0000-4000-8000-000000000001')->'checks'),2,'both phases distinct');
select lives_ok($$select public.unlink_asset_workspace_item('ae400000-0000-4000-8000-000000000001',current_setting('test.contents_link')::uuid)$$,'remove assignment only');
select is((select count(*) from public.expiry_items where name='Milk' and batch='LOT-1'),1::bigint,'source expiry retained');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select is((public.get_asset_workspace('ae400000-0000-4000-8000-000000000001')->>'canManage'),'false','staff can review assigned asset but cannot configure');
select throws_ok($$select public.unlink_asset_workspace_item('ae400000-0000-4000-8000-000000000001',current_setting('test.expected_link')::uuid)$$,'42501','asset setup unavailable','staff cannot remove expected target');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
select throws_ok($$select public.get_asset_workspace('ae400000-0000-4000-8000-000000000001')$$,'42501','asset workspace unavailable','other tenant denied');
reset role;
select * from finish();
rollback;
