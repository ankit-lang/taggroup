-- Korean versions of Meridian issues and Media items (shown when the site language is Korean).
-- Run in the Supabase SQL editor. Safe to run more than once.
-- ko holds the translated fields, e.g. {"title": "...", "summary": "...", "highlights": ["..."]}.
-- An empty or missing field falls back to the English text.

ALTER TABLE public.meridian_issues ADD COLUMN IF NOT EXISTS ko jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.media_items     ADD COLUMN IF NOT EXISTS ko jsonb NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
