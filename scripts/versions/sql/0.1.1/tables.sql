-- One row per visitor action; this table belongs only to 23_store.
CREATE TABLE IF NOT EXISTS public."23_buying_flow_events" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id text NOT NULL,
  session_id text NOT NULL,
  event text NOT NULL,
  product_id text,
  checkout_kind text,
  search_query text,
  results_count int,
  url text NOT NULL,
  locale text
);
CREATE INDEX IF NOT EXISTS "23_buying_flow_events_created_at_idx" ON public."23_buying_flow_events" (created_at DESC);
CREATE INDEX IF NOT EXISTS "23_buying_flow_events_event_idx" ON public."23_buying_flow_events" (event);
CREATE INDEX IF NOT EXISTS "23_buying_flow_events_user_id_idx" ON public."23_buying_flow_events" (user_id);
ALTER TABLE public."23_buying_flow_events" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = '23_buying_flow_events' AND policyname = 'Allow select for everyone') THEN
        CREATE POLICY "Allow select for everyone" ON public."23_buying_flow_events" FOR SELECT USING (true);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = '23_buying_flow_events' AND policyname = 'Allow insert for everyone') THEN
        CREATE POLICY "Allow insert for everyone" ON public."23_buying_flow_events" FOR INSERT WITH CHECK (true);
    END IF;
END
$$;

-- 👥 Users Table (created first for foreign key dependencies)
-- id/owner_id/cart.id are UUID (authed users, FK to auth.users); existing text DBs: migration 20260619_convert_23_ids_text_to_uuid.sql.
-- id is UUID — only real authenticated users are inserted here (FK to auth.users). No anonymous rows.
CREATE TABLE IF NOT EXISTS public."23_users" (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  username TEXT NOT NULL,
  email TEXT NOT NULL,
  avatar_url TEXT NULL,
  -- roles is TEXT[] so a user can hold multiple roles simultaneously e.g. ["ADMIN","SUPPORT"]
  roles TEXT[] NOT NULL DEFAULT '{"USER"}',
  email_confirmed_at TIMESTAMPTZ NULL,
  providers TEXT[] NULL DEFAULT '{}',
  -- Set automatically by a cross-project Tables import for recreated credentials accounts. The
  -- login UI sends these users through password recovery once; /api/auth/reset clears the flag.
  password_reset_required BOOLEAN NOT NULL DEFAULT false
);

-- Add the recovery and language columns to existing profiles.
ALTER TABLE public."23_users"
  ADD COLUMN IF NOT EXISTS password_reset_required BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public."23_users"
  ADD COLUMN IF NOT EXISTS preferred_language TEXT
  CHECK (preferred_language IN ('fi', 'en', 'ru', 'se'));

-- 🔐 RLS Policies for Users
ALTER TABLE public."23_users" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_users' AND policyname='Allow users to select their own row') THEN
    CREATE POLICY "Allow users to select their own row" ON public."23_users" FOR SELECT USING (auth.uid() = id);
  END IF;
END $$;


-- 🎫 Tickets Table
CREATE TABLE IF NOT EXISTS public."23_tickets" (
  id TEXT NOT NULL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_open BOOLEAN NOT NULL DEFAULT true,
  owner_username TEXT NOT NULL,
  -- ⚠️ KEEP AS TEXT — do NOT change to UUID. Tickets can be opened by ANONYMOUS users
  -- whose owner_id is NOT an auth.users(id), so it cannot be a UUID FK.
  -- When comparing to auth.uid() (uuid) cast the uuid -> text: owner_id = auth.uid()::text
  -- (never owner_id::uuid = auth.uid() — that throws 22P02 on non-uuid anonymous ids).
  owner_id text not null,
  last_message_body TEXT NOT NULL DEFAULT '',
  owner_avatar_url TEXT NULL,
  rate INTEGER NULL
);

-- 🔐 RLS Policies for Tickets
ALTER TABLE public."23_tickets" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_tickets' AND policyname='SUPPORT/ADMIN all access') THEN
    CREATE POLICY "SUPPORT/ADMIN all access" ON public."23_tickets" FOR ALL USING (
      EXISTS (SELECT 1 FROM public."23_users" WHERE id = auth.uid() AND roles && ARRAY['SUPPORT', 'ADMIN'])
    );
  END IF;
END $$;

-- 💬 Messages Table
CREATE TABLE IF NOT EXISTS public."23_messages" (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ticket_id TEXT NOT NULL REFERENCES public."23_tickets"(id) ON UPDATE CASCADE ON DELETE CASCADE,
  -- ⚠️ sender_id is TEXT (no FK): an ANONYMOUS user can send a message, so it is NOT an auth.users(id).
  -- Do NOT add a FK to 23_users(id) (uuid) — text cannot reference uuid.
  sender_id TEXT NOT NULL,
  sender_username TEXT NOT NULL,
  body TEXT NOT NULL,
  images TEXT[] NULL,
  seen BOOLEAN NOT NULL DEFAULT false,
  sender_avatar_url TEXT NULL
);

-- 🔐 RLS Policies for Messages
ALTER TABLE public."23_messages" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_messages' AND policyname='Allow insert for everyone') THEN
    CREATE POLICY "Allow insert for everyone" ON public."23_messages" FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_messages' AND policyname='SUPPORT/ADMIN select') THEN
    CREATE POLICY "SUPPORT/ADMIN select" ON public."23_messages" FOR SELECT USING (
      EXISTS (SELECT 1 FROM public."23_users" WHERE id = auth.uid() AND roles && ARRAY['SUPPORT', 'ADMIN'])
    );
  END IF;
END $$;

-- 🏷️ Categories Table
-- parent_id = NULL means root/parent category; subcategories reference their parent
CREATE TABLE IF NOT EXISTS public."23_categories" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  parent_id UUID NULL REFERENCES public."23_categories"(id) ON DELETE SET NULL
);

ALTER TABLE public."23_categories" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_categories' AND policyname='All users select') THEN
    CREATE POLICY "All users select" ON public."23_categories" FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_categories' AND policyname='Admin insert') THEN
    CREATE POLICY "Admin insert" ON public."23_categories" FOR INSERT WITH CHECK (
      EXISTS (SELECT 1 FROM public."23_users" WHERE id = auth.uid() AND roles && ARRAY['ADMIN'])
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_categories' AND policyname='Admin update') THEN
    CREATE POLICY "Admin update" ON public."23_categories" FOR UPDATE USING (
      EXISTS (SELECT 1 FROM public."23_users" WHERE id = auth.uid() AND roles && ARRAY['ADMIN'])
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_categories' AND policyname='Admin delete') THEN
    CREATE POLICY "Admin delete" ON public."23_categories" FOR DELETE USING (
      EXISTS (SELECT 1 FROM public."23_users" WHERE id = auth.uid() AND roles && ARRAY['ADMIN'])
    );
  END IF;
END $$;

-- 👁️ Category Views Table — per-user click counts for pill bar personalization
-- user_id TEXT (not UUID FK) — same pattern as 23_tickets, supports anonymous IDs
CREATE TABLE IF NOT EXISTS public."23_category_views" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public."23_categories"(id) ON DELETE CASCADE,
  view_count INTEGER NOT NULL DEFAULT 1,
  last_viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_23_category_views_user_id ON public."23_category_views"(user_id);
CREATE INDEX IF NOT EXISTS idx_23_category_views_category_id ON public."23_category_views"(category_id);

ALTER TABLE public."23_category_views" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_category_views' AND policyname='User select own') THEN
    CREATE POLICY "User select own" ON public."23_category_views"
      FOR SELECT USING (user_id = auth.uid()::text);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_category_views' AND policyname='Allow insert for everyone') THEN
    CREATE POLICY "Allow insert for everyone" ON public."23_category_views"
      FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_category_views' AND policyname='User update own') THEN
    CREATE POLICY "User update own" ON public."23_category_views"
      FOR UPDATE USING (user_id = auth.uid()::text);
  END IF;
END $$;

-- 🛒 Products Table
CREATE TABLE IF NOT EXISTS public."23_products" (
  price_id VARCHAR NOT NULL,
  id VARCHAR NOT NULL,
  translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  price NUMERIC NOT NULL, -- base price, used when no variant selected
  img_url VARCHAR[] NOT NULL,
  on_stock INTEGER NOT NULL, -- with variants = sum of variant quantities (auto); without variants = manual
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  variants JSONB NULL, -- [{id, label, image_url, price, quantity}]; quantity 0 = sold out
  likes_count INTEGER NOT NULL DEFAULT 0, -- popular = ORDER BY likes_count DESC
  rating_sum INTEGER NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0, -- avg = rating_sum / rating_count
  category_id UUID NULL REFERENCES public."23_categories"(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (price_id, owner_id, id)
);

-- 🔐 RLS Policies for Products
ALTER TABLE public."23_products" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_products' AND policyname='All users select') THEN
    CREATE POLICY "All users select" ON public."23_products" FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_products' AND policyname='Owner delete') THEN
    CREATE POLICY "Owner delete" ON public."23_products" FOR DELETE USING (owner_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_products' AND policyname='Owner update') THEN
    CREATE POLICY "Owner update" ON public."23_products" FOR UPDATE USING (owner_id = auth.uid());
  END IF;
END $$;

-- Remove the obsolete role-only insert policy. Keep any existing ownership policy.
DROP POLICY IF EXISTS "Auth insert" ON public."23_products";
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename = '23_products' AND policyname = 'Owner insert') THEN
    CREATE POLICY "Owner insert" ON public."23_products"
      FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = owner_id);
  END IF;
END $$;

-- 🛍️ Users Cart Table
CREATE TABLE IF NOT EXISTS public."23_users_cart" (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cart_products JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- 🔐 RLS Policies for Users Cart
ALTER TABLE public."23_users_cart" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_users_cart' AND policyname='Allow users to select their own cart') THEN
    CREATE POLICY "Allow users to select their own cart" ON public."23_users_cart" FOR SELECT USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_users_cart' AND policyname='Allow users to update their own cart') THEN
    CREATE POLICY "Allow users to update their own cart" ON public."23_users_cart" FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- =================================== 🖼️ PRODUCT PERSONALIZATION ===================================
-- Print area (in mm) + the mockup image + the rectangle on that mockup where the print lands.
-- Per-variant overrides are keyed by the variant id that already lives in "23_products".variants,
-- because variants are the size axis (S/M/L, 30x40 vs 50x70).
--   { "isEnabled": true,
--     "defaultConfig": { "mockupUrl": "...",
--                        "printArea":  {"widthMm":900,"heightMm":400,"minDpi":150},
--                        "mockupRect": {"leftPct":6.2,"topPct":12.4,"widthPct":87.6,"heightPct":39.0} },
--     "variantConfigs": { "<variantId>": { ...same shape... } } }
-- mockupRect is in % of the mockup image, so the preview overlay is the true print area at any screen size.

ALTER TABLE public."23_products"
  ADD COLUMN IF NOT EXISTS personalization JSONB NULL;

-- What the buyer uploaded, so the owner has the file to print after checkout.
-- user_id is TEXT: anonymous buyers use anonymousId_<uuid>, same as "23_tickets".owner_id.
-- owner_id is copied from the product so the owner lists their print jobs without a join.
CREATE TABLE IF NOT EXISTS public."23_personalized_designs" (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id          TEXT NOT NULL,
  owner_id         UUID NOT NULL REFERENCES auth.users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  product_id       VARCHAR NOT NULL,
  variant_id       TEXT NULL,
  source_url       TEXT NOT NULL,
  source_width_px  INTEGER NOT NULL,
  source_height_px INTEGER NOT NULL,
  print_width_mm   NUMERIC NOT NULL,
  print_height_mm  NUMERIC NOT NULL,
  placement        JSONB NOT NULL DEFAULT '{"scale":1,"offsetXPct":0,"offsetYPct":0}'::jsonb,
  effective_dpi    INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'draft'
);

CREATE INDEX IF NOT EXISTS idx_23_personalized_designs_owner ON public."23_personalized_designs"(owner_id, status);
CREATE INDEX IF NOT EXISTS idx_23_personalized_designs_user  ON public."23_personalized_designs"(user_id);

ALTER TABLE public."23_personalized_designs" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_personalized_designs' AND policyname='Anyone insert') THEN
    CREATE POLICY "Anyone insert" ON public."23_personalized_designs" FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_personalized_designs' AND policyname='Buyer or owner select') THEN
    CREATE POLICY "Buyer or owner select" ON public."23_personalized_designs" FOR SELECT
      USING (user_id = auth.uid()::text OR owner_id = auth.uid());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='23_personalized_designs' AND policyname='Owner update') THEN
    CREATE POLICY "Owner update" ON public."23_personalized_designs" FOR UPDATE USING (owner_id = auth.uid());
  END IF;
END $$;

-- Switch personalization on for one product to try it before the admin form exists.
-- Replace the mockup URL, the mm, the percentages and the product id.
--   UPDATE public."23_products"
--   SET personalization = jsonb_build_object(
--     'isEnabled', true,
--     'defaultConfig', jsonb_build_object(
--       'mockupUrl',  'https://<project>.supabase.co/storage/v1/object/public/23_product-images/mockups/mousepad.png',
--       'printArea',  jsonb_build_object('widthMm', 900, 'heightMm', 400, 'minDpi', 150),
--       'mockupRect', jsonb_build_object('leftPct', 6.2, 'topPct', 12.4, 'widthPct', 87.6, 'heightPct', 39.0)
--     )
--   )
--   WHERE id = '<prod_xxx>';

ALTER TABLE public."23_users"
  ADD COLUMN IF NOT EXISTS ai_pricing_enabled BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public."23_products"
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS ai_pricing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ai_price_baseline NUMERIC(12, 2);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."23_products"'::regclass AND conname = 'products_ai_price_baseline_positive'
  ) THEN
    ALTER TABLE public."23_products"
      ADD CONSTRAINT products_ai_price_baseline_positive
      CHECK (ai_price_baseline IS NULL OR ai_price_baseline > 0);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public."23_ai_price_runs" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_key DATE NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'completed', 'skipped', 'failed')),
  model TEXT NOT NULL DEFAULT 'gpt-5.4-mini',
  openai_response_id TEXT,
  sources JSONB NOT NULL DEFAULT '[]'::JSONB,
  eligible_count INTEGER NOT NULL DEFAULT 0 CHECK (eligible_count >= 0),
  proposal_count INTEGER NOT NULL DEFAULT 0 CHECK (proposal_count >= 0),
  error TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public."23_ai_price_proposals" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public."23_ai_price_runs"(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  owner_id UUID NOT NULL,
  product_name TEXT NOT NULL,
  current_price NUMERIC(12, 2) NOT NULL CHECK (current_price > 0),
  baseline_price NUMERIC(12, 2) NOT NULL CHECK (baseline_price > 0),
  proposed_price NUMERIC(12, 2) NOT NULL CHECK (proposed_price > 0),
  proposed_variants JSONB,
  reasoning VARCHAR(300) NOT NULL CHECK (char_length(trim(reasoning)) BETWEEN 1 AND 300),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (run_id, product_id),
  CHECK (
    proposed_price BETWEEN round(baseline_price * 0.875, 2)
    AND round(baseline_price * 1.125, 2)
  )
);

CREATE INDEX IF NOT EXISTS ai_price_proposals_owner_status_created_idx
  ON public."23_ai_price_proposals" (owner_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_price_proposals_product_status_idx
  ON public."23_ai_price_proposals" (product_id, status);

ALTER TABLE public."23_ai_price_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."23_ai_price_proposals" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename = '23_ai_price_runs' AND policyname = 'ai_price_runs_select_owner') THEN
    CREATE POLICY ai_price_runs_select_owner
      ON public."23_ai_price_runs"
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public."23_ai_price_proposals" proposal
          WHERE proposal.run_id = "23_ai_price_runs".id
            AND proposal.owner_id = auth.uid()
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename = '23_ai_price_proposals' AND policyname = 'ai_price_proposals_select_owner') THEN
    CREATE POLICY ai_price_proposals_select_owner
      ON public."23_ai_price_proposals"
      FOR SELECT
      TO authenticated
      USING (owner_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND tablename = '23_users' AND policyname = 'ai_pricing_update_own_user') THEN
    CREATE POLICY ai_pricing_update_own_user
      ON public."23_users"
      FOR UPDATE
      TO authenticated
      USING (id = auth.uid())
      WITH CHECK (id = auth.uid());
  END IF;
END $$;

-- Product column used by replenishment requests.
ALTER TABLE public."23_products"
  ADD COLUMN IF NOT EXISTS replanishment_requests_count INTEGER NOT NULL DEFAULT 0;

-- The Data API requires table grants as well as policies.
GRANT SELECT, INSERT ON public."23_buying_flow_events" TO anon, authenticated;
GRANT SELECT ON public."23_categories", public."23_products" TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public."23_categories", public."23_products" TO authenticated;
GRANT SELECT ON public."23_users", public."23_ai_price_runs", public."23_ai_price_proposals" TO authenticated;
-- The own-user UPDATE policy is for the AI pricing toggle. Keep profile roles server-managed.
REVOKE UPDATE ON public."23_users" FROM PUBLIC, anon, authenticated;
GRANT UPDATE (ai_pricing_enabled) ON public."23_users" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."23_tickets" TO authenticated;
GRANT INSERT ON public."23_messages", public."23_category_views", public."23_personalized_designs" TO anon, authenticated;
GRANT SELECT ON public."23_messages" TO authenticated;
GRANT SELECT, UPDATE ON public."23_category_views", public."23_users_cart", public."23_personalized_designs" TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public."23_buying_flow_events", public."23_users", public."23_tickets", public."23_messages",
  public."23_categories", public."23_category_views", public."23_products", public."23_users_cart",
  public."23_personalized_designs", public."23_ai_price_runs", public."23_ai_price_proposals"
TO service_role;

CREATE TABLE IF NOT EXISTS public."23_versions" (
  version text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz
);

DO $$
BEGIN
  IF to_regtype('public."23_version_email_status"') IS NULL THEN
    CREATE TYPE public."23_version_email_status" AS ENUM ('pending', 'sent');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public."23_version_email_deliveries" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL REFERENCES public."23_versions" (version),
  email text NOT NULL,
  status public."23_version_email_status" NOT NULL DEFAULT 'pending',
  first_attempt_at timestamptz,
  sent_at timestamptz,
  UNIQUE (version, email),
  CHECK ((status = 'sent') = (sent_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "23_version_email_pending_idx"
  ON public."23_version_email_deliveries" (version, id) WHERE status = 'pending';

ALTER TABLE public."23_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."23_version_email_deliveries" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."23_versions", public."23_version_email_deliveries" FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public."23_versions", public."23_version_email_deliveries" TO service_role;
GRANT UPDATE (first_attempt_at, status) ON public."23_version_email_deliveries" TO service_role;
