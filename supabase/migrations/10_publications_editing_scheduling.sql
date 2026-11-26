-- Publications: editing + scheduled publishing (same model as blogs, see 06).
-- Run in the Supabase SQL editor. Safe to run more than once.

-- 1. Publication date. Existing publications keep their upload date.
ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS published_at timestamptz;
ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS updated_at   timestamptz;
UPDATE public.publications SET published_at = created_at WHERE published_at IS NULL;
ALTER TABLE public.publications ALTER COLUMN published_at SET DEFAULT now();

CREATE INDEX IF NOT EXISTS publications_status_published_at_idx ON public.publications (status, published_at DESC);

-- 2. Scheduling. A scheduled publication is stored as status 'published' with a
--    future published_at. Visitors (anon) can only read rows whose date has
--    arrived, so it appears automatically at that moment — no cron job needed.
DROP POLICY IF EXISTS "Hide future-dated publications from visitors" ON public.publications;
CREATE POLICY "Hide future-dated publications from visitors" ON public.publications
  AS RESTRICTIVE FOR SELECT TO anon
  USING (published_at IS NULL OR published_at <= now());

-- 3. Refresh the API schema cache so the new columns are visible immediately.
NOTIFY pgrst, 'reload schema';
