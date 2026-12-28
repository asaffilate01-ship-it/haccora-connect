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
update public.purchase_orders set status='sent' where id=current_setting('test.order')::uuid;
select is((public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'invoice','I-7',1255)->>'variance')::bigint,100::bigint,'overcharge flagged');
select is((public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'invoice','i-7',1255)->>'invoices')::bigint,1255::bigint,'retry counted once');
select throws_ok($$select public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'invoice','I-7',100)$$,'P0001','Document amount conflict','no revision by retry');
select throws_ok($$select public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'credit','C-7',1500)$$,'P0001','Credit exceeds documented invoices','excess rollback');
select is((public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'credit','C-7',100)->>'variance')::bigint,0::bigint,'credit reconciled');
select is(jsonb_array_length(public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'substitution','S-7',0)->'documents'),3,'proposal retained');
select is((select status from public.purchase_orders where id=current_setting('test.order')::uuid),'sent','proposal does not fulfil');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.supplier_evidence(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid)$$,'42501','Purchasing approval required','staff denied');
select throws_ok($$select public.owner_kitchens('fb000000-0000-0000-0000-000000000001',auth.uid())$$,'42501','Active owner required','staff cannot compare kitchens');
select throws_ok($$select public.create_itemised_purchase('fb000000-0000-0000-0000-000000000001','fc000000-0000-0000-0000-000000000001',auth.uid(),gen_random_uuid(),'Test vendor','[]')$$,'42501','Selected kitchen permission required','staff blocked');
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000004',true);
select is((select count(*) from public.purchase_order_lines),0::bigint,'foreign tenant sees no lines');
reset role;
select * from finish();
rollback;
