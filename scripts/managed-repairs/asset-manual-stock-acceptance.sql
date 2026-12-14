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

select ok(not has_function_privilege('anon','public.create_asset_manual_stock(uuid,text,text,text,numeric,numeric,date,text,text,uuid)','EXECUTE'),'anonymous manual creation denied');
set local role authenticated;
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select ok(public.get_asset_manual_stock_capability('ae400000-0000-4000-8000-000000000001'),'owner can create product in selected kitchen');
select lives_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001','Chicken','kg','Meat',10,8,current_date+2,'LOT-MANUAL',null,'ae700000-0000-4000-8000-000000000001')$test$,'new stock product and dated batch saved together');
select is((select count(*) from public.stock_items where name='Chicken'),1::bigint,'new product registered once');
select is((select qty from public.stock_items where name='Chicken'),0::numeric,'manual assignment does not fabricate stock receipt');
select is((select qty from public.expiry_items where batch='LOT-MANUAL'),8::numeric,'actual dated contents recorded');
select is((select count(*) from public.asset_operational_links where asset_id='ae400000-0000-4000-8000-000000000001'),2::bigint,'both target and dated batch linked to fridge');
select throws_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001',' chicken ','kg','Meat',10,8,current_date+2,'LOT-MANUAL',null,'ae700000-0000-4000-8000-000000000002')$test$,'23505','product already exists; link the existing stock item','duplicate product rejected rather than duplicated');
select throws_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001','Cream','litres',null,5,3,null,null,null,'ae700000-0000-4000-8000-000000000003')$test$,'22023','invalid manual stock item or count evidence','undated physical count needs explanation');
select is((select count(*) from public.stock_items where name='Cream'),0::bigint,'failed input leaves no partial product');
select lives_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001','Cream','litres',null,5,3,null,null,'Label date not verified','ae700000-0000-4000-8000-000000000004')$test$,'undated count retained separately');
select is((select counted_qty from public.asset_inventory_observations where product_name='Cream'),3::numeric,'physical count retained');
select is((select count(*) from public.expiry_items where name='Cream'),0::bigint,'missing date not fabricated');
select lives_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001','Rice','kg',null,10,null,null,null,null,'ae700000-0000-4000-8000-000000000005')$test$,'expected product only with unknown actual');
select is((select count(*) from public.asset_inventory_observations where product_name='Rice'),0::bigint,'unknown count is not zero');
select throws_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000002','Other','kg',null,10,null,null,null,null,'ae700000-0000-4000-8000-000000000006')$test$,'42501','manual stock setup unavailable','other site denied');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select ok(not public.get_asset_manual_stock_capability('ae400000-0000-4000-8000-000000000001'),'staff without setup permission cannot create master data');
select throws_ok($test$select public.create_asset_manual_stock('ae400000-0000-4000-8000-000000000001','Staff product','kg',null,1,null,null,null,null,'ae700000-0000-4000-8000-000000000007')$test$,'42501','manual stock setup unavailable','unauthorised staff creation denied');
reset role;
select * from finish();
rollback;
