begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('fa000000-0000-0000-0000-000000000001','receipt-owner@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000002','receipt-staff@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000003','receipt-chef@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000004','receipt-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('fb000000-0000-0000-0000-000000000001','Receipt stock company','receipt-test-company','fa000000-0000-0000-0000-000000000001',now(),'paid'),
('fb000000-0000-0000-0000-000000000002','Other receipt stock company','receipt-test-other','fa000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'receipt-test-%';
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
update public.stock_items set supplier='Supplier A' where id='fd000000-0000-0000-0000-000000000001';
insert into public.stock_items(id,organization_id,location_id,name,qty,unit,par,created_by,supplier) values
('fd000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','Flour',0,'kg',10,'fa000000-0000-0000-0000-000000000001','Supplier A'),
('fd000000-0000-0000-0000-000000000005','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','Flour',0,'g',10,'fa000000-0000-0000-0000-000000000001','Supplier A');

insert into public.goods_in_logs(id,organization_id,location_id,user_id,supplier,product,delivery_reference,batch_lot,
quantity,unit,status,packaging_ok,condition_ok,allergen_label_ok,delivery_temp_c,temp_ok,corrective_action,use_by,received_at,stock_posting_eligible)
values
('f1000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-1','LOT-1',2.5,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour',' note-1 ','lot-1',2.5,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-3','LOT-3',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',false),
('f1000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-4','LOT-4',1,'kg','rejected',true,true,true,5,true,'Returned affected goods',(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000005','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-5','LOT-5',1,'kg','partial',true,true,true,5,true,'Returned affected goods',(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000006','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-6','LOT-6',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date-1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000007','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-7','LOT-7',1,'g','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000008','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Sugar','NOTE-8','LOT-8',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000009','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000001','Supplier A','Rice','NOTE-9','LOT-9',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000010','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-10','LOT-10',3,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000011','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-11','LOT-11',13,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000012','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-12','',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000013','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Other supplier','Flour','NOTE-13','LOT-13',1,'kg','accepted',true,true,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000014','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-14','LOT-14',1,'kg','accepted',true,false,true,5,true,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true),
('f1000000-0000-0000-0000-000000000015','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-15','LOT-15',1,'kg','accepted',true,true,true,9,false,null,(now() at time zone 'Europe/London')::date+1,clock_timestamp()-interval '1 minute',true);

select ok(not has_function_privilege('anon','public.post_goods_in_to_stock(uuid,uuid,numeric,timestamptz,boolean)','EXECUTE'),'anonymous posting denied');
select ok(not has_function_privilege('authenticated','public.stock_receipt_identity(public.goods_in_logs)','EXECUTE'),'internal source key helper denied');
select ok(not has_column_privilege('authenticated','public.stock_items','last_stock_receipt_id','UPDATE'),'direct marker update denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),false)$$,'22023','confirm the delivery is not already in stock','explicit stock review required');
select lives_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'accepted receipt posts');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),7.5::numeric,'accepted receipt increases stock once');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001'),1::bigint,'receipt creates no extra generic adjustment');
select is((select movement_type from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000001'),'receipt','source movement correctly labelled');
select is((select balance_before from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000001'),5::numeric,'prior balance captured');
select is((select balance_after from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000001'),7.5::numeric,'committed balance captured');
select is((select recorded_by from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000001'),'fa000000-0000-0000-0000-000000000001'::uuid,'actor attributed');
select is((public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',5,(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true))->>'id',(select id::text from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000001'),'retry returns original movement even after quantity changed');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),7.5::numeric,'retry does not credit twice');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000004',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000004'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000004'),true)$$,'22023','receipt already posted to a different item or requires reconciliation','cannot post same source to another item');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000002','fd000000-0000-0000-0000-000000000004',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000004'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000004'),true)$$,'22023','matching delivery note and lot already posted; reconcile instead','duplicate supplier note and lot under different id denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000003','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','legacy receipt requires manual reconciliation','legacy source excluded');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000004','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','rejected source excluded');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000005','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','partial source excluded');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000006','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','expired use-by excluded');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000007','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','stock product, supplier or unit mismatch','unit mismatch denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000008','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','stock product, supplier or unit mismatch','product mismatch denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000009','fd000000-0000-0000-0000-000000000002',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000002'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000002'),true)$$,'42501','receipt unavailable','other kitchen receipt denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000010','fd000000-0000-0000-0000-000000000001',5,(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','stock changed; refresh and confirm again','stale reviewed balance denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000012','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','missing lot excluded');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000013','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','stock product, supplier or unit mismatch','supplier mismatch denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000014','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','unconfirmed condition denied');
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000015','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'22023','receipt is not eligible for inventory posting','failed measured temperature denied');
select throws_ok($$insert into public.stock_items(organization_id,location_id,created_by,name,qty,unit,par,last_stock_receipt_id)
values('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Flour',1,'kg',2,'f1000000-0000-0000-0000-000000000001')$$,'42501',null,'cannot inject posting marker on creation');

reset role;
alter table public.stock_movements add constraint test_receipt_movement_failure check(quantity<>13) not valid;
set local role authenticated;
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000011','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'23514',null,'movement failure rejects receipt increment');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),7.5::numeric,'failed posting rolls back quantity');
select is((select count(*) from public.stock_movements where reference_id='f1000000-0000-0000-0000-000000000011'),0::bigint,'failed posting leaves no movement');
select lives_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000010','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'second valid receipt increments stock');
select is((select qty::numeric from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),10.5::numeric,'second receipt balance');
select lives_ok($$update public.stock_items set qty=10 where id='fd000000-0000-0000-0000-000000000001'$$,'ordinary stock count still works after posting');
select is((select count(*) from public.stock_movements where stock_item_id='fd000000-0000-0000-0000-000000000001' and movement_type='adjustment'),1::bigint,'subsequent count creates only generic adjustment');
select is(((public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',5,(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true))->>'balance_after')::numeric,7.5::numeric,'retry preserves original balance evidence');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000010','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'42501','receiving permission required','staff cannot post');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000003',true);
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'42501','receipt unavailable','chef cannot post other kitchen');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000004',true);
select throws_ok($$select public.post_goods_in_to_stock('f1000000-0000-0000-0000-000000000001','fd000000-0000-0000-0000-000000000001',(select qty from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),(select updated_at from public.stock_items where id='fd000000-0000-0000-0000-000000000001'),true)$$,'42501','receipt unavailable','unrelated company cannot post');
reset role;
select * from finish();
rollback;
