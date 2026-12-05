BEGIN;
SELECT plan(8);

SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.training_sandbox_settings'::regclass), 'settings use RLS');
SELECT ok((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.training_sandbox_sessions'::regclass), 'sessions use RLS');
SELECT ok(NOT has_table_privilege('anon', 'public.training_sandbox_settings', 'SELECT'), 'anon cannot read code digest');
SELECT ok(NOT has_table_privilege('authenticated', 'public.training_sandbox_settings', 'SELECT'), 'authenticated cannot read code digest');
SELECT ok(NOT has_table_privilege('anon', 'public.training_sandbox_sessions', 'SELECT'), 'anon cannot read sessions');
SELECT ok(NOT has_table_privilege('authenticated', 'public.training_sandbox_sessions', 'UPDATE'), 'authenticated cannot alter sessions');
SELECT ok(has_table_privilege('service_role', 'public.training_sandbox_sessions', 'INSERT'), 'server can create training sessions');
SELECT is((SELECT count(*)::integer FROM public.training_sandbox_settings), 0, 'no default access code');

SELECT * FROM finish();
ROLLBACK;
