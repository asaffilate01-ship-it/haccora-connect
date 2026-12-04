begin;
select no_plan();

insert into auth.users(id,email,aud,role) values
('fa000000-0000-0000-0000-000000000001','po-owner@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000002','po-staff@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000003','po-chef@site.test','authenticated','authenticated'),
('fa000000-0000-0000-0000-000000000004','po-other@site.test','authenticated','authenticated');
insert into public.organizations(id,name,slug,created_by,access_approved_at,access_approval_type) values
('fb000000-0000-0000-0000-000000000001','Procurement company','po-test-company','fa000000-0000-0000-0000-000000000001',now(),'paid'),
('fb000000-0000-0000-0000-000000000002','Other procurement company','po-test-other','fa000000-0000-0000-0000-000000000004',now(),'paid');
insert into public.subscriptions(organization_id,plan,status,seats,currency)
select id,'complete','active',5,'gbp' from public.organizations where slug like 'po-test-%';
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
insert into public.purchase_orders(id,organization_id,location_id,created_by,po_number,supplier,status,total_eur,line_count,created_at)
values
('f2000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','PO-1','Supplier A','sent',50,1,now()-interval '1 day'),
('f2000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','PO-2','Supplier A','sent',20,0,now()-interval '1 day'),
('f2000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','PO-3','Supplier A','draft',10,0,now()-interval '1 day'),
('f2000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000001','PO-4','Supplier A','sent',5,0,now()-interval '1 day'),
('f2000000-0000-0000-0000-000000000005','fb000000-0000-0000-0000-000000000002','fc000000-0000-0000-0000-000000000003','fa000000-0000-0000-0000-000000000004','PO-5','Supplier A','sent',5,0,now()-interval '1 day');
insert into public.purchase_order_lines(organization_id,purchase_order_id,description,quantity,unit,unit_price_eur)
values ('fb000000-0000-0000-0000-000000000001','f2000000-0000-0000-0000-000000000001','Flour',5,'kg',10),
('fb000000-0000-0000-0000-000000000001','f2000000-0000-0000-0000-000000000004','Rice',2,'kg',2);

insert into public.goods_in_logs(id,organization_id,location_id,user_id,supplier,product,delivery_reference,batch_lot,
quantity,unit,status,packaging_ok,condition_ok,allergen_label_ok,delivery_temp_c,temp_ok,corrective_action,received_at)
values
('f3000000-0000-0000-0000-000000000001','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-1','LOT-1',2,'kg','accepted',true,true,true,5,true,null,now()-interval '1 hour'),
('f3000000-0000-0000-0000-000000000002','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-2','LOT-2',1,'kg','rejected',false,true,true,5,true,'Returned goods',now()-interval '1 hour'),
('f3000000-0000-0000-0000-000000000003','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier B','Flour','NOTE-3','LOT-3',1,'kg','accepted',true,true,true,5,true,null,now()-interval '1 hour'),
('f3000000-0000-0000-0000-000000000004','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002','fa000000-0000-0000-0000-000000000003','Supplier A','Rice','NOTE-4','LOT-4',1,'kg','accepted',true,true,true,5,true,null,now()-interval '1 hour'),
('f3000000-0000-0000-0000-000000000005','fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Supplier A','Flour','NOTE-5','LOT-5',1,'kg','accepted',true,true,true,5,true,null,now()-interval '2 days');

select ok(not has_function_privilege('anon','public.link_purchase_order_receipt(uuid,uuid,boolean)','EXECUTE'),'anonymous linking denied');
select ok(not has_table_privilege('authenticated','public.purchase_order_receipt_links','INSERT'),'cannot forge link');
select ok(not has_table_privilege('authenticated','public.purchase_order_receipt_links','DELETE'),'cannot erase link');
select ok(not has_column_privilege('authenticated','public.purchase_orders','location_id','UPDATE'),'cannot reassign order');
select ok(not has_table_privilege('authenticated','public.purchase_orders','DELETE'),'cannot delete orders');

set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select is((select count(*) from public.purchase_orders),4::bigint,'owner can read company orders');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001',false)$$,'22023','review and confirm the receipt association','requires explicit review');
select lives_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001',true)$$,'link accepted receipt');
select is((select count(*) from public.purchase_order_receipt_links),1::bigint,'one immutable association');
select is((select linked_by from public.purchase_order_receipt_links where receipt_id='f3000000-0000-0000-0000-000000000001'),'fa000000-0000-0000-0000-000000000001'::uuid,'reviewer derived from session');
select is((public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001',true))->>'id',
(select id::text from public.purchase_order_receipt_links where receipt_id='f3000000-0000-0000-0000-000000000001'),'same receipt retry returns original');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000002','f3000000-0000-0000-0000-000000000001',true)$$,'22023','receipt already associated with another order; reconcile manually','cannot link same receipt to another order');
select lives_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000002',true)$$,'rejection evidence can be associated');
select is((select status from public.purchase_orders where id='f2000000-0000-0000-0000-000000000001'),'sent','link does not mark order fulfilled');
select is((select count(*) from public.stock_movements),0::bigint,'link does not post inventory');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000003',true)$$,'22023','receipt does not match the reviewed purchase order','supplier mismatch');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000004',true)$$,'42501','receipt unavailable','other kitchen receipt denied');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000005',true)$$,'22023','receipt does not match the reviewed purchase order','predating order denied');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000003','f3000000-0000-0000-0000-000000000003',true)$$,'22023','receipt does not match the reviewed purchase order','draft cannot receive associations');
select throws_ok($$update public.purchase_orders set status='received' where id='f2000000-0000-0000-0000-000000000001'$$,'22023','order completion requires reviewed line allocation','cannot blindly mark order received');
select lives_ok($$update public.purchase_orders set status='sent' where id='f2000000-0000-0000-0000-000000000003'$$,'approved external dispatch permitted');
select is((select status from public.purchase_orders where id='f2000000-0000-0000-0000-000000000003'),'sent','dispatch status saved');
select throws_ok($$insert into public.purchase_orders(organization_id,location_id,created_by,po_number,supplier,status,total_eur)
values('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','FORGED','Supplier A','received',10)$$,'42501',null,'cannot insert completed order');
select throws_ok($$insert into public.purchase_order_lines(organization_id,purchase_order_id,description,quantity,unit,unit_price_eur)
values('fb000000-0000-0000-0000-000000000001','f2000000-0000-0000-0000-000000000001','Extra',1,'kg',1)$$,'42501',null,'cannot alter dispatched order lines');

select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select is((select count(*) from public.purchase_orders),3::bigint,'staff sees assigned kitchen');
select is((select count(*) from public.purchase_order_lines),1::bigint,'staff cannot see other kitchen lines');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001',true)$$,'42501','receiving permission required','staff cannot link receipts');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000003',true);
select is((select count(*) from public.purchase_orders),1::bigint,'chef sees assigned site orders');
select is((select count(*) from public.purchase_order_receipt_links),0::bigint,'chef cannot see other site receipt links');
select throws_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000001','f3000000-0000-0000-0000-000000000001',true)$$,'42501','purchase order unavailable','chef cannot associate other site order');
select lives_ok($$select public.link_purchase_order_receipt('f2000000-0000-0000-0000-000000000004','f3000000-0000-0000-0000-000000000004',true)$$,'chef associates own kitchen receipt');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000004',true);
select is((select count(*) from public.purchase_order_receipt_links),0::bigint,'other company links isolated');
select is((select count(*) from public.purchase_orders),1::bigint,'other company orders isolated');
reset role;
select * from finish();
rollback;
