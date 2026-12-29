-- Stopgap for the LIVE database, until the version with admin login goes live.
--
-- Stops visitors reading past orders (customer names and phone numbers), while
-- the current live site can still place new ones. Run the whole file in the
-- live project's SQL Editor. It changes no data and removes no existing rules.
--
-- Orders can then only be viewed in the Supabase dashboard: Table Editor > orders.
-- supabase_admin_security.sql replaces this when you go live.
--
-- To undo:
--   DROP POLICY "Visitors cannot read orders" ON public.orders;
--   DROP FUNCTION public.orders_write_only();

BEGIN;

-- The live site saves an order with an "upsert", which Postgres counts as a
-- read too, so blocking all reads would silently lose orders. Saving arrives
-- as a POST to the table; reading, changing and deleting do not. /rpc/ is
-- excluded because GraphQL reads also arrive as a POST.
-- It raises an error instead of returning nothing, because the live site
-- replaces a customer's own saved order list with whatever it receives.
CREATE OR REPLACE FUNCTION public.orders_write_only() RETURNS BOOLEAN
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF current_setting('request.method', true) = 'POST'
     AND coalesce(current_setting('request.path', true), '') NOT LIKE '%/rpc/%' THEN
    RETURN true;
  END IF;
  RAISE EXCEPTION 'Orders are private' USING ERRCODE = '42501';
END $$;

-- RESTRICTIVE: applies on top of the existing rules instead of adding access.
DROP POLICY IF EXISTS "Visitors cannot read orders" ON public.orders;
CREATE POLICY "Visitors cannot read orders" ON public.orders AS RESTRICTIVE
  FOR SELECT TO anon, authenticated USING (public.orders_write_only());

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

COMMIT;

SELECT policyname, permissive, cmd, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'orders';
