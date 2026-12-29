-- Supabase Schema for Chems Root Catalog

-- 1. Create Products Table
CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  composition TEXT NOT NULL,
  description TEXT,
  price NUMERIC NOT NULL,
  rate NUMERIC,            -- admin-only buying/cost rate (nullable; shows "NA" when empty)
  category TEXT NOT NULL,
  labels TEXT[] DEFAULT '{}',
  image TEXT,
  badge TEXT,
  packaging TEXT,
  "visualAid" TEXT         -- optional second image; quoted to match the JS key
);

-- If the products table already exists, add the rate column with:
--   ALTER TABLE products ADD COLUMN IF NOT EXISTS rate NUMERIC;
--   ALTER TABLE products ADD COLUMN IF NOT EXISTS "visualAid" TEXT;

-- 2. Create Orders Table
CREATE TABLE orders (
  order_id TEXT PRIMARY KEY,
  customer JSONB NOT NULL,
  items JSONB NOT NULL,
  total_boxes INTEGER NOT NULL,
  item_count INTEGER NOT NULL,
  placed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  status TEXT DEFAULT 'pending'
);

-- 3. Access rules
-- Locked until you run supabase_admin_security.sql, which lets visitors read
-- products and gives the admin user full access.
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
