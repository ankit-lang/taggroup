-- Two independent newsletters, each with its own subscriber list, plus an archive of every issue sent.
--   capital_growth = TAG Capital & Growth (every Friday)
--   tax_finance    = TAG Tax & Finance    (every Tuesday)
-- Run in the Supabase SQL editor. Safe to run more than once.
-- The old public.subscribers table is left untouched (read-only backup; old unsubscribe links still work).

-- 1. Subscriber lists: one row per (newsletter, e-mail) with its own status and unsubscribe link.
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  newsletter        text NOT NULL CHECK (newsletter IN ('capital_growth', 'tax_finance')),
  email             text NOT NULL CHECK (email = lower(btrim(email)) AND email LIKE '%@%'),
  name              text,
  company           text,
  designation       text,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unsubscribed')),
  source            text,
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (newsletter, email)
);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_list_idx ON public.newsletter_subscribers (newsletter, status);
CREATE INDEX IF NOT EXISTS newsletter_subscribers_email_idx ON public.newsletter_subscribers (email);

CREATE OR REPLACE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS touch_updated_at ON public.newsletter_subscribers;
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON public.newsletter_subscribers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Personal data → Super Admins only (the website's sign-up form and senders use the server-side service key).
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Super admins manage newsletter subscribers" ON public.newsletter_subscribers;
CREATE POLICY "Super admins manage newsletter subscribers" ON public.newsletter_subscribers
  FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- 2. Existing subscribers → both lists (decision 08 Dec 2026). Unsubscribed people stay unsubscribed.
--    One row per e-mail: if the old table has the same address twice, "active" wins.
INSERT INTO public.newsletter_subscribers (newsletter, email, status, source, created_at)
SELECT n.key, s.email, s.status, 'migrated', s.created_at
FROM (
  SELECT DISTINCT ON (lower(btrim(email)))
         lower(btrim(email)) AS email,
         CASE WHEN status = 'active' THEN 'active' ELSE 'unsubscribed' END AS status,
         coalesce(created_at, now()) AS created_at
  FROM public.subscribers
  WHERE email LIKE '%@%'
  ORDER BY lower(btrim(email)), (status = 'active') DESC, created_at
) s
CROSS JOIN (VALUES ('capital_growth'), ('tax_finance')) AS n(key)
ON CONFLICT (newsletter, email) DO NOTHING;

-- 3. Archive of every issue sent (Gmail forwarder, admin compose page, automatic edition).
--    html is self-contained (inline images embedded) so issues can be exported years later.
CREATE TABLE IF NOT EXISTS public.newsletter_issues (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  newsletter   text NOT NULL CHECK (newsletter IN ('capital_growth', 'tax_finance')),
  title        text NOT NULL,
  html         text NOT NULL,
  source       text NOT NULL DEFAULT 'gmail' CHECK (source IN ('gmail', 'admin', 'auto')),
  message_id   text UNIQUE,
  issue_date   date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  sent_count   integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  status       text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'failed')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_issues_date_idx ON public.newsletter_issues (newsletter, issue_date DESC);
-- The same forwarded issue (same subject) can only be archived/sent once per list.
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_issues_gmail_title_idx
  ON public.newsletter_issues (newsletter, lower(title)) WHERE source = 'gmail';

ALTER TABLE public.newsletter_issues ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Super admins read newsletter issues" ON public.newsletter_issues;
CREATE POLICY "Super admins read newsletter issues" ON public.newsletter_issues
  FOR SELECT TO authenticated USING (public.is_super_admin());
DROP POLICY IF EXISTS "Super admins delete newsletter issues" ON public.newsletter_issues;
CREATE POLICY "Super admins delete newsletter issues" ON public.newsletter_issues
  FOR DELETE TO authenticated USING (public.is_super_admin());

-- Admin → Activity Log: record new issues (status changes show as "status: sent").
DROP TRIGGER IF EXISTS log_activity ON public.newsletter_issues;
CREATE TRIGGER log_activity AFTER INSERT OR UPDATE OR DELETE ON public.newsletter_issues
  FOR EACH ROW EXECUTE FUNCTION public.log_activity();

NOTIFY pgrst, 'reload schema';
