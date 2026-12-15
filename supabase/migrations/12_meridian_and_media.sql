-- Meridian (monthly PDF newsletter) archive + Media items, both managed from the admin panel.
-- Run in the Supabase SQL editor. Safe to run more than once.
-- Files live in Cloudinary: PDFs as raw uploads (download), plus the same PDF as an image upload
-- whose page 1 is the cover (.../image/upload/pg_1,.../<id>.jpg).

-- 1. Meridian issues -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meridian_issues (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_month date NOT NULL UNIQUE CHECK (extract(day FROM issue_month) = 1), -- first day of the month
  title       text NOT NULL,                       -- e.g. Tax & Regulatory - November 2026
  coverage    text,                                -- e.g. 1 - 30 November 2026
  summary     text,
  highlights  text[] NOT NULL DEFAULT '{}',        -- the three feature lines on the cover
  pdf_url     text NOT NULL,
  pdf_bytes   integer,
  page_count  integer,
  cover_url   text,
  status      text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meridian_issues_month_idx ON public.meridian_issues (status, issue_month DESC);

-- 2. Media items ---------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind        text NOT NULL CHECK (kind IN ('press', 'speaking', 'article', 'recognition')),
  title       text NOT NULL,
  event_date  date NOT NULL,
  outlet      text,          -- host / publication / outlet
  people      text,          -- speaker(s) or author(s)
  summary     text,
  link_url    text,
  link_label  text,
  photos      text[] NOT NULL DEFAULT '{}',
  featured    boolean NOT NULL DEFAULT false,
  status      text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS media_items_date_idx ON public.media_items (status, event_date DESC);

-- 3. updated_at, RLS (visitors read published rows; staff manage), activity log ----------------
CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['meridian_issues', 'media_items'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS touch_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()', t);
    EXECUTE format('DROP TRIGGER IF EXISTS log_activity ON public.%I', t);
    EXECUTE format('CREATE TRIGGER log_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_activity()', t);

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Visitors read published" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Visitors read published" ON public.%I FOR SELECT TO anon, authenticated USING (status = ''published'')', t);
    EXECUTE format('DROP POLICY IF EXISTS "Staff read all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Staff read all" ON public.%I FOR SELECT TO authenticated USING (public.is_staff())', t);
    EXECUTE format('DROP POLICY IF EXISTS "Staff create" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Staff create" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_staff())', t);
    EXECUTE format('DROP POLICY IF EXISTS "Staff edit" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Staff edit" ON public.%I FOR UPDATE TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff())', t);
    EXECUTE format('DROP POLICY IF EXISTS "Staff delete" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Staff delete" ON public.%I FOR DELETE TO authenticated USING (public.is_staff())', t);
  END LOOP;
END $$;

-- Content (the four Meridian issues + existing media items) is in supabase/seed/12_seed_meridian_and_media.sql;
-- it is loaded separately so this file stays short and contains no prose.

NOTIFY pgrst, 'reload schema';
