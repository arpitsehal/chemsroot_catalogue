-- Secure admin access for the Chems Root catalogue.
--
-- BEFORE RUNNING
--   1. The website version with email login must already be deployed for this
--      database. Older versions stop loading products once this has run.
--   2. Supabase dashboard > Authentication > Users > Add user > Create new user.
--      Use a new, strong password and tick "Auto Confirm User".
--   3. Put that user's email in the line marked CHANGE THIS below.
--
-- Then run the whole file in the SQL Editor. It is all-or-nothing, and safe
-- to run again (for example with another email, to add a second admin).
--
-- It replaces every existing access rule on products and orders, and the
-- rules for the product-images photo storage. It does not change any data.

BEGIN;

-- ── Who is an admin ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE
);
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY; -- no rules: not readable from the website
REVOKE ALL ON public.admins FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  admin_email TEXT := 'you@example.com'; -- <<< CHANGE THIS
  admin_id UUID;
BEGIN
  SELECT id INTO admin_id FROM auth.users WHERE lower(email) = lower(trim(admin_email));
  IF admin_id IS NULL THEN
    RAISE EXCEPTION 'No user with email "%". Create the user first, then put their email in this script. Nothing was changed.', admin_email;
  END IF;
  INSERT INTO public.admins (user_id) VALUES (admin_id) ON CONFLICT DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.admins WHERE user_id = (SELECT auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ── Remove the old open rules ──────────────────────────────
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname FROM pg_policies
    WHERE (schemaname = 'public' AND tablename IN ('products', 'orders'))
       OR (schemaname = 'storage' AND tablename = 'objects'
           AND coalesce(qual, '') || coalesce(with_check, '') LIKE '%product-images%')
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END $$;
DROP FUNCTION IF EXISTS public.orders_write_only(); -- from supabase_live_hide_orders.sql

-- ── Products: visitors read everything except rate ─────────
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.products FROM PUBLIC, anon, authenticated;
-- A new column stays hidden from visitors until it is added here and to
-- PUBLIC_COLUMNS in js/supabase.js.
GRANT SELECT (id, name, composition, description, price, category, labels, image, badge, packaging, "visualAid")
  ON public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
CREATE POLICY "Visitors can read products" ON public.products FOR SELECT TO anon USING (true);
CREATE POLICY "Admins manage products" ON public.products FOR ALL TO authenticated
  USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));

-- ── Orders: admins only ────────────────────────────────────
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.orders FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.orders TO authenticated;
CREATE POLICY "Admins read orders" ON public.orders FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY "Admins delete orders" ON public.orders FOR DELETE TO authenticated USING ((SELECT public.is_admin()));

-- ── Product photos: admins upload, everyone views by link ──
CREATE POLICY "Admins manage product images" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'product-images' AND (SELECT public.is_admin()))
  WITH CHECK (bucket_id = 'product-images' AND (SELECT public.is_admin()));

COMMIT;

-- Lists any other photo storage rules. Expected: only "Admins manage product
-- images". Another row may still let visitors change photos, so review it.
SELECT policyname, cmd, roles, qual, with_check FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects';
