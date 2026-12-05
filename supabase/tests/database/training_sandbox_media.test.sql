BEGIN;
SELECT plan(5);
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid='public.training_sandbox_media'::regclass), 'training media uses RLS');
SELECT ok(NOT has_table_privilege('anon','public.training_sandbox_media','SELECT'), 'anonymous media read denied');
SELECT ok(NOT has_table_privilege('authenticated','public.training_sandbox_media','INSERT'), 'ordinary authenticated media write denied');
SELECT ok(has_table_privilege('service_role','public.training_sandbox_media','INSERT'), 'server media insert allowed');
INSERT INTO public.training_sandbox_sessions (token_digest,generation,expires_at,state)
VALUES (repeat('c',64),gen_random_uuid(),now()+interval '1 hour','{}'::jsonb);
INSERT INTO public.training_sandbox_media (session_digest,id,slot,mime,payload,byte_count,sha256)
VALUES (repeat('c',64),gen_random_uuid(),1,'image/png','AAAAAAAAAAAAAAAA',12,repeat('d',64));
DELETE FROM public.training_sandbox_sessions WHERE token_digest=repeat('c',64);
SELECT is((SELECT count(*)::integer FROM public.training_sandbox_media WHERE session_digest=repeat('c',64)),0,'session deletion cascades to attachments');
SELECT * FROM finish();
ROLLBACK;
