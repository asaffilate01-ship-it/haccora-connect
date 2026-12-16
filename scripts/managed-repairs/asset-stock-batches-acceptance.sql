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

select ok(not has_function_privilege('anon','public.create_asset_stock_batch(uuid,uuid,numeric,date,text,uuid)','EXECUTE'),'anonymous batch creation denied');
select ok(not has_table_privilege('authenticated','public.asset_stock_batch_associations','UPDATE'),'association immutable');
select ok(not has_table_privilege('authenticated','public.asset_stock_batch_associations','DELETE'),'association not removable by client');
select ok(not has_column_privilege('authenticated','public.asset_stock_batch_associations','created_at','INSERT'),'client cannot fabricate creation time');
select ok(not has_column_privilege('authenticated','public.asset_stock_batch_associations','created_by','INSERT'),'client cannot fabricate actor');
set local role authenticated;
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select set_config('test.batch_expected',public.link_asset_workspace_item('ae400000-0000-4000-8000-000000000001','expected','ae500000-0000-4000-8000-000000000001',5)::text,true);
select ok((public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')->>'canCreate')::boolean,'owner may create');
select is(public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001',current_setting('test.batch_expected')::uuid,2.5,current_date+3,'LOT-A','ae600000-0000-4000-8000-000000000001'),'ae600000-0000-4000-8000-000000000001'::uuid,'create product-linked lot');
select is(public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001',current_setting('test.batch_expected')::uuid,2.5,current_date+3,'LOT-A','ae600000-0000-4000-8000-000000000001'),'ae600000-0000-4000-8000-000000000001'::uuid,'same request returns same immutable association');
select throws_ok($$select public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001',current_setting('test.batch_expected')::uuid,3,current_date+3,'LOT-A','ae600000-0000-4000-8000-000000000001')$$,'22023','request already used for different evidence','changed retry denied');
select throws_ok($$select public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001',current_setting('test.batch_expected')::uuid,2.5,current_date+3,'LOT-A','ae600000-0000-4000-8000-000000000002')$$,'23505','batch already associated; review existing evidence','new request cannot duplicate lot');
select throws_ok($$select public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001','ae500000-0000-4000-8000-000000000002',2,current_date+3,'LOT-X','ae600000-0000-4000-8000-000000000003')$$,'42501','assigned product unavailable','unassigned stock ID cannot be substituted');
select is((select count(*) from public.expiry_items where batch='LOT-A'),1::bigint,'one expiry record');
select is((select qty from public.stock_items where id='ae500000-0000-4000-8000-000000000001'),12::numeric,'site balance unchanged');
select is((public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')->'rows'->0->>'stock_item_id'),'ae500000-0000-4000-8000-000000000001','explicit product identity visible');
select is((public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')->'rows'->0->>'linked'),'true','assigned placement visible');
select lives_ok($$select public.unlink_asset_workspace_item('ae400000-0000-4000-8000-000000000001',(select l.id from public.asset_operational_links l join public.asset_stock_batch_associations a on a.expiry_item_id=l.expiry_item_id where a.id='ae600000-0000-4000-8000-000000000001'))$$,'unlink placement without deleting historical association');
select is((public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')->'rows'->0->>'linked'),'false','unlinked placement explicitly historical');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select is((public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')->>'canCreate'),'false','staff can review but not create');
select throws_ok($$select public.create_asset_stock_batch('ae400000-0000-4000-8000-000000000001',current_setting('test.batch_expected')::uuid,2,current_date+3,'LOT-B','ae600000-0000-4000-8000-000000000004')$$,'42501','batch setup unavailable','staff cannot create');
select set_config('request.jwt.claim.sub','ae100000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"ae100000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2"}',true);
select is((select count(*) from public.asset_stock_batch_associations),0::bigint,'other tenant cannot read association');
select throws_ok($$select public.get_asset_stock_batches('ae400000-0000-4000-8000-000000000001')$$,'42501','asset batch evidence unavailable','foreign asset denied');
reset role;
select * from finish();
rollback;

