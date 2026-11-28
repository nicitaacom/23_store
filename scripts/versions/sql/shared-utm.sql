-- =================================== 📊 utm_stats table (SHARED across 14, 23, 28, 29) ===================================
-- Unified UTM tracking across all portfolio projects
-- ⚠️ SHARED TABLE: Projects 14_portfolio, 23_store, 28_notion-clone, 29_ai-companion use this same utm_stats table
-- All UTM tracking data is aggregated in a single shared Supabase table

CREATE TABLE IF NOT EXISTS public.utm_stats (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id     TEXT NOT NULL,
  source      TEXT,
  medium      TEXT,
  campaign    TEXT,
  url         TEXT,
  user_agent  TEXT
);

-- Geo columns. Nullable on purpose: projects 14/28/29 keep writing only the JSON in `user_agent` and
-- keep working untouched - 23_store writes both and reads the column first, the JSON second.
ALTER TABLE public.utm_stats ADD COLUMN IF NOT EXISTS country_code TEXT;
ALTER TABLE public.utm_stats ADD COLUMN IF NOT EXISTS country      TEXT;
ALTER TABLE public.utm_stats ADD COLUMN IF NOT EXISTS region       TEXT;
ALTER TABLE public.utm_stats ADD COLUMN IF NOT EXISTS city         TEXT;

CREATE INDEX IF NOT EXISTS idx_utm_stats_created_at ON public.utm_stats(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_utm_stats_user_id    ON public.utm_stats(user_id);
CREATE INDEX IF NOT EXISTS idx_utm_stats_source     ON public.utm_stats(source);
CREATE INDEX IF NOT EXISTS idx_utm_stats_campaign   ON public.utm_stats(campaign);
CREATE INDEX IF NOT EXISTS idx_utm_stats_country    ON public.utm_stats(country_code);

-- Before/after check for the period scan the stats page runs (plan-10 task 4). The created_at index
-- above already exists, so this is a measurement, not a change:
--   EXPLAIN ANALYZE SELECT id, user_id, created_at, source, medium, campaign, url, user_agent
--   FROM public.utm_stats
--   WHERE created_at >= date_trunc('month', NOW()) AND created_at < date_trunc('month', NOW()) + INTERVAL '1 month';
-- A "Seq Scan on utm_stats" line there means the planner ignores the index because the table is still
-- small - nothing to add, re-measure when the row count grows.

-- 🔐 RLS Policies
ALTER TABLE public.utm_stats ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'utm_stats' AND policyname = 'Allow select for everyone') THEN
        CREATE POLICY "Allow select for everyone" ON public.utm_stats FOR SELECT USING (true);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'utm_stats' AND policyname = 'Allow insert for everyone') THEN
        CREATE POLICY "Allow insert for everyone" ON public.utm_stats FOR INSERT WITH CHECK (true);
    END IF;
END
$$;

ALTER TABLE public.utm_stats FORCE ROW LEVEL SECURITY;


-- Grant only the operations the tracking and stats pages use on fresh projects.
GRANT SELECT, INSERT ON public.utm_stats TO anon, authenticated, service_role;
