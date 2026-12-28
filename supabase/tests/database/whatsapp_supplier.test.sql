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
select set_config('test.order',(select id::text from public.purchase_orders where po_number='PO-fe000000-0000-0000-0000-000000000001'),true);
select ok(not has_function_privilege('authenticated','public.wa_receive(uuid,text,text,text,uuid)','EXECUTE'),'webhook isolated');
select ok(not has_table_privilege('authenticated','public.wa_supplier_orders','SELECT'),'private supplier phone');
select set_config('test.preview',public.wa_release(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'view')->>'preview',true);
select throws_ok($$select public.wa_release(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'release','+447700900111','wrong')$$,'P0001','Release unavailable','changed preview');
select set_config('test.code',public.wa_release(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'release','+447700900111',current_setting('test.preview'))->>'code',true);
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000002',true);
select throws_ok($$select public.wa_release(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'view')$$,'42501','Approver required','staff denied');
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('a',32),'+447700900112','ORDER',current_setting('test.code')::uuid),'This order is unavailable. Contact the kitchen.','wrong number');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000002','SM'||repeat('b',32),'+447700900111','ORDER',current_setting('test.code')::uuid),'This order is unavailable. Contact the kitchen.','wrong business');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('c',32),'+447700900111','ACK',current_setting('test.code')::uuid),'This order is unavailable. Contact the kitchen.','cannot accept unseen');
select ok(position('Rice' in public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('d',32),'+447700900111','ORDER',current_setting('test.code')::uuid))>0,'confirmed number reads order');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('d',32),'+447700900111','ORDER',current_setting('test.code')::uuid),null::text,'retry suppressed');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('8',32),'+447700900111','SUBSCRIBE',current_setting('test.code')::uuid),'Future order alerts enabled for this kitchen. Reply STOP at any time.','explicit opt-in');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('e',32),'+447700900111','STOP',null),'Order alerts stopped and open links cancelled.','opt out');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('f',32),'+447700900111','ACK',current_setting('test.code')::uuid),'This order is unavailable. Contact the kitchen.','revoked');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','fa000000-0000-0000-0000-000000000001',true);
select set_config('test.code',public.wa_release(public.current_organization_id(),public.current_location_id(),auth.uid(),current_setting('test.order')::uuid,'release','+447700900111',current_setting('test.preview'))->>'code',true);
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role service_role;
select is(public.wa_claim_notice('fb000000-0000-0000-0000-000000000001'),null::jsonb,'withdrawn consent suppresses notice');
reset role;
update public.wa_supplier_consent set enabled=true,changed_at=now()-interval '1 day';
set local role service_role;
select is(public.wa_claim_notice('fb000000-0000-0000-0000-000000000002'),null::jsonb,'other business cannot claim');
select is(public.wa_claim_notice('fb000000-0000-0000-0000-000000000001')->>'code',current_setting('test.code'),'opted in before release');
select is(public.wa_claim_notice('fb000000-0000-0000-0000-000000000001'),null::jsonb,'no second claim');
select ok(public.wa_finish_notice('fb000000-0000-0000-0000-000000000001',current_setting('test.code')::uuid,'SM'||repeat('9',32)),'provider acceptance recorded');
select ok(position('Milk' in public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('1',32),'+447700900111','ORDER',current_setting('test.code')::uuid))>0,'new release');
select is(public.wa_receive('fb000000-0000-0000-0000-000000000001','SM'||repeat('2',32),'+447700900111','ACK',current_setting('test.code')::uuid),'Acknowledgement recorded. No receipt or payment has been recorded.','supplier accepts');
reset role;
select is((select status from public.purchase_orders where id=current_setting('test.order')::uuid),'sent','only now sent');
select is((select count(*) from public.supplier_order_evidence where order_id=current_setting('test.order')::uuid),1::bigint,'single acknowledgement');
select * from finish();
rollback;
