begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('ea000000-0000-0000-0000-000000000001','waste-owner@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000002','waste-staff@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000003','waste-chef@site.test','authenticated','authenticated'),
('ea000000-0000-0000-0000-000000000004','waste-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('eb000000-0000-0000-0000-000000000001','Waste stock company','waste-test-company','ea000000-0000-0000-0000-000000000001',now(),'paid'),
('eb000000-0000-0000-0000-000000000002','Other waste stock company','waste-test-other','ea000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'waste-test-%';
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
insert into public.stock_items(id,organization_id,location_id,name,qty,unit,par,created_by) values
('ed000000-0000-0000-0000-000000000001','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','Flour',5,'kg',10,'ea000000-0000-0000-0000-000000000001'),
('ed000000-0000-0000-0000-000000000002','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000002','Rice',7,'kg',10,'ea000000-0000-0000-0000-000000000001'),
('ed000000-0000-0000-0000-000000000003','eb000000-0000-0000-0000-000000000002','ec000000-0000-0000-0000-000000000003','Sugar',1,'kg',2,'ea000000-0000-0000-0000-000000000004');
update public.stock_items set supplier='Supplier A' where id='ed000000-0000-0000-0000-000000000001';
insert into public.stock_items(id,organization_id,location_id,name,qty,unit,par,created_by,supplier) values
('ed000000-0000-0000-0000-000000000004','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','Flour',0,'kg',10,'ea000000-0000-0000-0000-000000000001','Supplier A'),
('ed000000-0000-0000-0000-000000000005','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','Flour',0,'g',10,'ea000000-0000-0000-0000-000000000001','Supplier A');


insert into public.waste_entries(id,organization_id,location_id,user_id,item,qty,unit,reason,logged_at,stock_posting_eligible) values
('e1000000-0000-0000-0000-000000000001','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',2,'kg','Over-prep',now()-interval '1 minute',true),
('e1000000-0000-0000-0000-000000000002','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',1,'kg','Over-prep',now()-interval '1 minute',false),
('e1000000-0000-0000-0000-000000000003','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',10,'kg','Over-prep',now()-interval '1 minute',true),
('e1000000-0000-0000-0000-000000000004','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',1,'g','Over-prep',now()-interval '1 minute',true),
('e1000000-0000-0000-0000-000000000005','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',2,'kg','Over-prep',now()-interval '1 minute',true),
('e1000000-0000-0000-0000-000000000006','eb000000-0000-0000-0000-000000000001','ec000000-0000-0000-0000-000000000001','ea000000-0000-0000-0000-000000000001','Flour',1,'kg','Over-prep',now()-interval '1 minute',true);
select ok(not has_function_privilege('anon','public.post_waste_to_stock(uuid,uuid,numeric,timestamptz,boolean,numeric,text,text)','EXECUTE'),'anonymous posting denied');
select ok(not has_function_privilege('anon','public.get_waste_stock_review(uuid)','EXECUTE'),'anonymous review denied');
select ok(not has_column_privilege('authenticated','public.stock_items','last_stock_waste_id','UPDATE'),'direct marker update denied');
set local role authenticated;
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000001',true);
select is(public.get_waste_stock_review('e1000000-0000-0000-0000-000000000001')->>'status','review','new evidence can be reviewed');
select is((public.get_waste_stock_review('e1000000-0000-0000-0000-000000000001')->>'count')::int,2,'only matching stock in selected kitchen and same unit');
select is(public.get_waste_stock_review('e1000000-0000-0000-0000-000000000002')->>'status','reconcile','historic evidence requires reconciliation');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),false,2,'Flour','kg')$$,'22023','confirm waste has not already been deducted','explicit confirmation required');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,1,'Flour','kg')$$,'22023','waste evidence changed; refresh and review again','stale source denied');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000002','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,1,'Flour','kg')$$,'22023','legacy waste requires manual reconciliation','historic source denied');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000003','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,10,'Flour','kg')$$,'22023','insufficient recorded stock; reconcile instead','negative stock denied');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000004','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,1,'Flour','g')$$,'22023','stock product or unit mismatch','unit mismatch denied');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001',99,(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,2,'Flour','kg')$$,'22023','stock changed; refresh and confirm again','stale balance denied');
select lives_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,2,'Flour','kg')$$,'waste deduction successfully posted');
select is((select qty::numeric from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),3::numeric,'stock decreases once');
select is((select count(*) from public.stock_movements where stock_item_id='ed000000-0000-0000-0000-000000000001'),1::bigint,'one movement not generic adjustment');
select is((select quantity from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000001'),-2::numeric,'signed waste quantity');
select is((select movement_type from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000001'),'waste','waste type');
select is((select balance_before from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000001'),5::numeric,'before balance');
select is((select balance_after from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000001'),3::numeric,'after balance');
select is(public.get_waste_stock_review('e1000000-0000-0000-0000-000000000001')->>'status','posted','review returns committed evidence');
select is((public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000001',5,(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,2,'Flour','kg'))->>'id',(select id::text from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000001'),'retry returns original movement');
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000001','ed000000-0000-0000-0000-000000000004',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000004'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000004'),true,2,'Flour','kg')$$,'22023','waste already posted elsewhere or requires reconciliation','duplicate source cannot be posted to another item');
select throws_ok($$update public.waste_entries set qty=3 where id='e1000000-0000-0000-0000-000000000001'$$,'42501','posted waste source is immutable; reconcile separately','posted source cannot be altered');
select throws_ok($$update public.waste_entries set stock_posting_eligible=true where id='e1000000-0000-0000-0000-000000000002'$$,'42501','waste posting eligibility is immutable','historic eligibility cannot be promoted');
reset role;
alter table public.stock_movements add constraint test_waste_movement_failure check(reference_id<>'e1000000-0000-0000-0000-000000000005') not valid;
set local role authenticated;
select throws_ok($$select public.post_waste_to_stock('e1000000-0000-0000-0000-000000000005','ed000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),true,2,'Flour','kg')$$,'23514',null,'ledger failure rolls back deduction');
select is((select qty::numeric from public.stock_items where id='ed000000-0000-0000-0000-000000000001'),3::numeric,'failed ledger leaves stock unchanged');
select is((select count(*) from public.stock_movements where reference_id='e1000000-0000-0000-0000-000000000005'),0::bigint,'failed movement absent');
update public.stock_items set qty=4 where id='ed000000-0000-0000-0000-000000000001';
select is((select count(*) from public.stock_movements where stock_item_id='ed000000-0000-0000-0000-000000000001' and movement_type='adjustment'),1::bigint,'manual movement still recorded');
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.get_waste_stock_review('e1000000-0000-0000-0000-000000000006')$$,'42501','stock posting permission required','staff or different selected kitchen/tenant denied');
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000003',true);
select throws_ok($$select public.get_waste_stock_review('e1000000-0000-0000-0000-000000000006')$$,'42501','waste source unavailable','staff or different selected kitchen/tenant denied');
select set_config('request.jwt.claim.sub','ea000000-0000-0000-0000-000000000004',true);
select throws_ok($$select public.get_waste_stock_review('e1000000-0000-0000-0000-000000000006')$$,'42501','waste source unavailable','staff or different selected kitchen/tenant denied');
reset role;
select * from finish();
rollback;
