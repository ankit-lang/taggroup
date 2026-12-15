-- Korean versions of Publications (title + content), shown when the site language is Korean.
-- Run in the Supabase SQL editor. Safe to run more than once.
-- An empty or missing field falls back to the English text.

ALTER TABLE public.publications ADD COLUMN IF NOT EXISTS ko jsonb NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
