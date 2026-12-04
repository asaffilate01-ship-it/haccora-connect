begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('fa000000-0000-0000-0000-000000000001','stock-owner@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000002','stock-staff@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000003','stock-chef@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000004','stock-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('fb000000-0000-0000-0000-000000000001','Stock company','stock-test-company','fa000000-0000-0000-0000-000000000001',now(),'paid'),
('fb000000-0000-0000-0000-000000000002','Other stock company','stock-test-other','fa000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'stock-test-%';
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
insert into public.stock_items(id,organization_id,location_id,name,qty,unit,par,created_by) values
('fd000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','Flour',5,'kg',10,'fa000000-0000-0000-0000-000000000001'),
('fd000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002','Rice',7,'kg',10,'fa000000-0000-0000-0000-000000000001'),
('fd000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000002','fc000000-0000-0000-0000-000000000003','Sugar',1,'kg',2,'fa000000-0000-0000-0000-000000000004');
-- Historical movements do not gain invented before/after values.
insert into public.stock_movements(organization_id,location_id,stock_item_id,movement_type,quantity,recorded_by)
values('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002',
'fd000000-0000-0000-0000-000000000002','adjustment',1,'fa000000-0000-0000-0000-000000000003');

select ok(not has_function_privilege('anon','public.stock_site_access(uuid,uuid,boolean)','EXECUTE'),'anonymous site helper denied');
select ok(not has_function_privilege('authenticated','public.capture_stock_balance_adjustment()','EXECUTE'),'trigger is not a public write API');
select ok(not has_table_privilege('authenticated','public.stock_movements','INSERT'),'clients cannot fabricate movements');
select ok(not has_table_privilege('authenticated','public.stock_movements','UPDATE'),'clients cannot rewrite movements');
select ok(not has_table_privilege('authenticated','public.stock_movements','DELETE'),'clients cannot delete movements');
select ok(not has_table_privilege('authenticated','public.stock_items','DELETE'),'stock identity cannot be deleted');
select ok(not has_column_privilege('authenticated','public.stock_items','location_id','UPDATE'),'stock site cannot be reassigned');
select ok(not has_column_privilege('authenticated','public.stock_items','unit','UPDATE'),'unit cannot be changed on an existing balance');

set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select is((select count(*) from public.stock_items),2::bigint,'owner can oversee both kitchens');
select lives_ok($$update public.stock_items set qty=8 where id='fd000000-0000-0000-0000-000000000001' and qty=5$$,'selected kitchen count succeeds');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),8::numeric,'new balance saved');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),1::bigint,'one movement created');
select is((select quantity from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),3::numeric,'movement has signed delta');
select is((select balance_before from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),5::numeric,'before balance preserved');
select is((select balance_after from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),8::numeric,'after balance preserved');
select is((select unit_snapshot from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),'kg','unit captured');
select is((select recorded_by from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),'fa000000-0000-0000-0000-000000000001'::uuid,'actor derived from authenticated session');
select lives_ok($$update public.stock_items set qty=8 where id='fd000000-0000-0000-0000-000000000001'$$,'unchanged count is harmless');
select lives_ok($$update public.stock_items set qty=10 where id='fd000000-0000-0000-0000-000000000001' and qty=5$$,'stale comparison updates no row');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),1::bigint,'no movement for unchanged or stale write');
select throws_ok($$update public.stock_items set qty=-1 where id='fd000000-0000-0000-0000-000000000001'$$,'42501',null,'negative new balance denied');
select lives_ok($$update public.stock_items set qty=2 where id='fd000000-0000-0000-0000-000000000001' and qty=8$$,'lower count allowed');
select is((select quantity from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001' and balance_after=2),(-6)::numeric,'negative adjustment records reduction');
select lives_ok($$insert into public.stock_items(id,organization_id,location_id,name,qty,unit,par,created_by)
values('fd000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','Oil',2,'l',5,'fa000000-0000-0000-0000-000000000001')$$,'new stock record creates opening adjustment');
select is((select balance_before from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000004'),0::numeric,'opening balance starts at zero');
select ok((select balance_before is null and balance_after is null from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000002'),'legacy movement is not reconstructed');

reset role;
-- Force the ledger insert to fail and prove the balance cannot commit independently.
alter table public.stock_movements add constraint test_reject_delta check(quantity<>13) not valid;
set local role authenticated;
select throws_ok($$update public.stock_items set qty=15 where id='fd000000-0000-0000-0000-000000000001'$$,'23514',null,'movement failure rejects the balance change');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),2::numeric,'stock rollback is atomic');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),2::bigint,'failed movement leaves no history');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select is((select count(*) from public.stock_items),2::bigint,'staff sees assigned kitchen only');
select is((select count(*) from public.stock_movements where location_id='fc000000-0000-0000-0000-000000000002'),0::bigint,'staff cannot read other kitchen movements');
select lives_ok($$update public.stock_items set qty=99 where id='fd000000-0000-0000-0000-000000000001'$$,'read-only staff update affects no row');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),2::numeric,'staff cannot adjust balances');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000003',true);
select is((select count(*) from public.stock_items),1::bigint,'chef sees assigned kitchen only');
select lives_ok($$update public.stock_items set qty=9 where id='fd000000-0000-0000-0000-000000000002'$$,'chef can record own kitchen quantity');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000002' and balance_after=9),1::bigint,'chef adjustment recorded');
reset role;
update public.profiles set current_location_id='fc000000-0000-0000-0000-000000000001'
where id='fa000000-0000-0000-0000-000000000003';
set local role authenticated;
select ok(not public.stock_site_access('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',true),'forged selected kitchen does not expand access');
select is((select count(*) from public.stock_items where location_id='fc000000-0000-0000-0000-000000000001'),0::bigint,'other kitchen stock stays hidden');

reset role;
update public.profiles set current_location_id='fc000000-0000-0000-0000-000000000002'
where id='fa000000-0000-0000-0000-000000000003';
insert into public.organization_roles(id,organization_id,name,base_role,action_permissions,created_by)
values('fe000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001',
'Read-only kitchen chef','chef',array[]::text[],'fa000000-0000-0000-0000-000000000001');
update public.organization_memberships set role_profile_id='fe000000-0000-0000-0000-000000000001'
where user_id='fa000000-0000-0000-0000-000000000003';
set local role authenticated;
select ok(not public.stock_site_access('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002',true),'custom role without receiving permission cannot write');
select lives_ok($$update public.stock_items set qty=20 where id='fd000000-0000-0000-0000-000000000002'$$,'custom role update affects no row');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000002'),9::numeric,'permission revocation preserves current balance');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000004',true);
select is((select count(*) from public.stock_items),1::bigint,'unrelated tenant remains isolated');
select is((select count(*) from public.stock_movements),0::bigint,'unrelated tenant cannot read stock history');
reset role;
select * from finish();
rollback;
