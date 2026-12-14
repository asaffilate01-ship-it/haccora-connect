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

select ok(not has_function_privilege('anon','public.get_asset_inventory_observations(uuid)','EXECUTE'),'anonymous counts denied');
select ok(not has_table_privilege('authenticated','public.asset_inventory_observations','UPDATE'),'count history cannot be edited');
select ok(not has_table_privilege('authenticated','public.asset_inventory_observations','DELETE'),'count history cannot be deleted');
select ok(not has_column_privilege('authenticated','public.asset_inventory_observations','reference_qty','INSERT'),'client cannot spoof reference quantity');
select ok(not has_column_privilege('authenticated','public.asset_inventory_observations','recorded_at','INSERT'),'client cannot spoof server time');
set local role authenticated;
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select set_config('test.expected_link',public.link_asset_workspace_item('ae400000-0000-4000-8000-000000000001','expected','ae500000-0000-4000-8000-000000000001',5)::text,true);
select set_config('test.contents_link',public.create_asset_contents('ae400000-0000-4000-8000-000000000001','Milk',4,'litres',current_date+2,'LOT-COUNT')::text,true);
select is(jsonb_array_length(public.get_asset_inventory_observations('ae400000-0000-4000-8000-000000000001')->'observations'),0,'no observations is not a zero count');
select set_config('test.count_id',public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000001',current_setting('test.expected_link')::uuid,5,'','ae600000-0000-4000-8000-000000000001')::text,true);
select is(public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000001',current_setting('test.expected_link')::uuid,5,'','ae600000-0000-4000-8000-000000000001')::text,current_setting('test.count_id'),'same request returns same observation');
select throws_ok($$select public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000001',current_setting('test.expected_link')::uuid,4,'Used one litre','ae600000-0000-4000-8000-000000000001')$$,'22023','observation request conflicts with an existing record','request identity cannot be reused for a different observation');
select throws_ok($$select public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000001',current_setting('test.contents_link')::uuid,3,'','ae600000-0000-4000-8000-000000000002')$$,'22023','variance or unknown reference needs an observation note','different physical count requires a note');
select lives_ok($$select public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000001',current_setting('test.contents_link')::uuid,3,'One litre not present','ae600000-0000-4000-8000-000000000002')$$,'record physical batch quantity separately');
select is((select count(*) from public.asset_inventory_observations),2::bigint,'only two committed count records');
select is((select variance from public.asset_inventory_observations where assignment_id=current_setting('test.contents_link')::uuid),(-1)::numeric,'variance uses recorded batch quantity');
select is((select qty from public.stock_items where id='ae500000-0000-4000-8000-000000000001'),12::numeric,'physical count does not update stock ledger');
select is((select qty from public.expiry_items where batch='LOT-COUNT'),4::numeric,'physical count does not overwrite recorded lot quantity');
select throws_ok($$select public.record_asset_inventory_observation('ae400000-0000-4000-8000-000000000002',current_setting('test.expected_link')::uuid,5,'','ae600000-0000-4000-8000-000000000003')$$,'42501','asset count unavailable','owner must switch site');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
select throws_ok($$select public.get_asset_inventory_observations('ae400000-0000-4000-8000-000000000001')$$,'42501','asset count unavailable','other tenant cannot read counts');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select lives_ok($$select public.unlink_asset_workspace_item('ae400000-0000-4000-8000-000000000001',current_setting('test.contents_link')::uuid)$$,'unlink source assignment without erasing historical count');
select is((select count(*) from public.asset_inventory_observations),2::bigint,'unlinked observation retained');
select is(jsonb_array_length(public.get_asset_inventory_observations('ae400000-0000-4000-8000-000000000001')->'observations'),1,'current display excludes unlinked observation');
reset role;
select * from finish();
rollback;
