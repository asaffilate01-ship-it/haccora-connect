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
insert into public.suppliers(organization_id,location_id,created_by,name,status,cert_expires_on)
values ('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001','fa000000-0000-0000-0000-000000000001','Test vendor','approved',current_date+20);
select ok(not has_function_privilege('anon','public.create_itemised_purchase(uuid,uuid,uuid,uuid,text,jsonb)','EXECUTE'),'anon blocked');
select ok(not has_table_privilege('authenticated','public.purchase_draft_requests','SELECT'),'private request ledger');
set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select ok(public.can_create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',auth.uid()),'approved owner and kitchen');
select is((public.create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',auth.uid(),'fe000000-0000-0000-0000-000000000001','Test vendor',
'[{"description":"Rice","quantity":"1.5","unit":"kg","pence":103},{"description":"Milk","quantity":"2","unit":"L","pence":500}]')->>'pence')::numeric,1155::numeric,'round each line to a penny');
select lives_ok($$select public.create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',auth.uid(),'fe000000-0000-0000-0000-000000000001','Test vendor',
'[{"description":"Rice","quantity":"1.5","unit":"kg","pence":103},{"description":"Milk","quantity":"2","unit":"L","pence":500}]')$$,'retry');
select throws_ok($$select public.create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',auth.uid(),'fe000000-0000-0000-0000-000000000001','Test vendor',
'[{"description":"Milk","quantity":"2","unit":"L","pence":500}]')$$,'P0001','Request conflict','changed payload refused');
select throws_ok($$select public.create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000002',auth.uid(),gen_random_uuid(),'Test vendor','[]')$$,'42501','Selected kitchen permission required','wrong kitchen refused before data inspection');
select is((select count(*) from public.purchase_orders where status='draft' and line_count=2),1::bigint,'single draft');
select is(jsonb_array_length(public.owner_kitchens('fb000000-0000-0000-0000-000000000001',auth.uid())->'sites'),2,'both owned kitchens only');
select is((select sum((s->>'orders')::int) from jsonb_array_elements(public.owner_kitchens('fb000000-0000-0000-0000-000000000001',auth.uid())->'sites') s),1::bigint,'open order counted once');
select throws_ok($$select public.owner_kitchens('fb000000-0000-0000-0000-000000000002',auth.uid())$$,'42501','Active owner required','owner cannot compare another business');
select is((select count(*) from public.purchase_order_lines),2::bigint,'no duplicate lines');
select ok(not has_table_privilege('authenticated','public.supplier_order_evidence','INSERT'),'no direct supplier evidence writes');
select set_config('test.order',(select id::text from public.purchase_orders where po_number='PO-fe000000-0000-0000-0000-000000000001'),true);
select throws_ok($$select public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid)$$,'P0001','Dispatched order required','draft cannot be invoiced');

reset role;
insert into auth.users(id,email,aud,role) values('fa000000-0000-0000-0000-000000000005','external@site.test','authenticated','authenticated');
insert into public.vendor_order_access(account,organization_id,location_id,supplier_id,granted_at)
select 'fa000000-0000-0000-0000-000000000005',organization_id,location_id,supplier_id,created_at-interval '1 minute' from public.purchase_draft_requests where order_id=current_setting('test.order')::uuid;
select ok(not has_table_privilege('authenticated','public.vendor_order_access','insert'),'no self enrolment');
set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000005',true);
select is(public.vendor_orders(auth.uid()),'[]'::jsonb,'draft hidden');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
update public.purchase_orders set status='sent' where id=current_setting('test.order')::uuid;
select is(public.vendor_orders(auth.uid()),'[]'::jsonb,'owner is not supplier');
select throws_ok($$select public.vendor_orders('fa000000-0000-0000-0000-000000000005')$$,'42501','Account required','no impersonation');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000005',true);
select is(jsonb_array_length(public.vendor_orders(auth.uid())),1,'assigned order');
select throws_ok($$select public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,'in_transit')$$,'P0001','Accept first','ordered status');
select lives_ok($$select public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,'accepted')$$,'accept');
select lives_ok($$select public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,'accepted')$$,'retry');
select lives_ok($$select public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,'in_transit','ETA 09:30')$$,'delivery');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select is(jsonb_array_length(public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,null,'',true)->0->'updates'),2,'buyer sees two events');
reset role;
update public.vendor_order_access set revoked_at=now() where account='fa000000-0000-0000-0000-000000000005';
set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000005',true);
select is(public.vendor_orders(auth.uid()),'[]'::jsonb,'revocation');
select throws_ok($$select public.vendor_orders(auth.uid(),current_setting('test.order')::uuid,'issue','late')$$,'42501','Order unavailable','revocation stops replies');
select * from finish();
rollback;
