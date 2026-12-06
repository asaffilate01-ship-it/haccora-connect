-- Data-only catalogue alignment. No customer subscriptions, payment identifiers,
-- provider charges, or existing contracts are changed. Review on the exact
-- Haccora backend before execution. The franchise tier stays inactive.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.platform_plan_catalog
     WHERE code = 'solo' AND name IN ('Solo','Food Cart','Essentials')
       AND monthly_price_pence = 999 AND included_seats IN (5,7)
       AND max_locations = 1 AND active
  ) OR NOT EXISTS (
    SELECT 1 FROM public.platform_plan_catalog
     WHERE code = 'complete' AND monthly_price_pence = 2499
       AND included_seats = 1000 AND max_locations = 1 AND active
  ) OR NOT EXISTS (
    SELECT 1 FROM public.platform_plan_catalog
     WHERE code = 'group' AND name IN ('Small Group','Group')
       AND monthly_price_pence = 5999 AND included_seats = 5000
       AND max_locations = 3 AND active
  ) OR EXISTS (
    SELECT 1 FROM public.platform_plan_catalog WHERE code = 'franchise' AND active
  ) THEN
    RAISE EXCEPTION 'Catalogue differs from reviewed baseline; stop for commercial review';
  END IF;

  UPDATE public.platform_plan_catalog
     SET name = 'Essentials', included_seats = 7, updated_at = clock_timestamp()
   WHERE code = 'solo' AND (name <> 'Essentials' OR included_seats <> 7);
  UPDATE public.platform_plan_catalog
     SET name = 'Group', updated_at = clock_timestamp()
   WHERE code = 'group' AND name <> 'Group';

  INSERT INTO public.platform_plan_catalog (
    code, name, monthly_price_pence, included_seats, max_locations,
    custom_roles_limit, enabled_modules, active, display_order
  )
  SELECT 'franchise','Franchise',14999,included_seats,5,
         custom_roles_limit,enabled_modules,false,35
    FROM public.platform_plan_catalog WHERE code = 'group'
  ON CONFLICT (code) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1 FROM public.platform_plan_catalog
     WHERE code = 'franchise' AND monthly_price_pence = 14999
       AND max_locations = 5 AND NOT active
  ) THEN RAISE EXCEPTION 'Franchise draft catalogue verification failed'; END IF;
END $$;
COMMIT;
