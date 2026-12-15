-- Seed for migration 12 (run after it). Safe to run more than once.

-- 4. Seed: the four Meridian issues already uploaded to Cloudinary (December 2026) --------------
INSERT INTO public.meridian_issues (issue_month, title, coverage, summary, highlights, pdf_url, pdf_bytes, page_count, cover_url) VALUES
('2026-08-01', 'Tax & Regulatory — August 2026', '1 June – 31 July 2026',
 'Bilateral pricing agreements, EY US secondments under the India–US treaty, GST appeals after common adjudication and the India–UK trade and social security agreements.',
 ARRAY['India signs 220 pricing agreements', 'EY US secondments and the India–US treaty', 'GST appeals after common adjudication'],
 'https://res.cloudinary.com/ol9mrpjo/raw/upload/v1797360083/meridian/TAG_Meridian_August_2026.pdf', 4645061, 31,
 'https://res.cloudinary.com/ol9mrpjo/image/upload/pg_1,w_700,c_limit,q_auto,f_jpg/meridian/covers/tag-meridian-2026-08.jpg'),
('2026-09-01', 'Tax & Regulatory — September 2026', '1 – 30 September 2026',
 'Form 3CEB and audit deadlines, Schedule E for property purchases from non-residents, emSigner for new GST tokens and the revised periods for realising export proceeds.',
 ARRAY['Form 3CEB and audit deadlines', 'Property purchases from non-residents', 'New timelines for export proceeds'],
 'https://res.cloudinary.com/ol9mrpjo/raw/upload/v1797360089/meridian/TAG_Meridian_September_2026.pdf', 3150138, 17,
 'https://res.cloudinary.com/ol9mrpjo/image/upload/pg_1,w_700,c_limit,q_auto,f_jpg/meridian/covers/tag-meridian-2026-09.jpg'),
('2026-10-01', 'Tax & Regulatory — October 2026', '1 – 31 October 2026',
 $q$The OECD review of India’s country-by-country reporting, the India–Mauritius protocol and principal purpose test, Form 173A and CBIC’s interim GST enforcement instructions.$q$,
 ARRAY[$q$India’s country-by-country reporting review$q$, 'India–Mauritius treaty benefits', 'Interim limits on GST enforcement'],
 'https://res.cloudinary.com/ol9mrpjo/raw/upload/v1797360093/meridian/TAG_Meridian_October_2026.pdf', 3211325, 17,
 'https://res.cloudinary.com/ol9mrpjo/image/upload/pg_1,w_700,c_limit,q_auto,f_jpg/meridian/covers/tag-meridian-2026-10.jpg'),
('2026-11-01', 'Tax & Regulatory — November 2026', '1 – 30 November 2026',
 $q$Transfer pricing tolerance and segmentation, the India–Mauritius treaty on fund units, GST on corporate guarantees and the RBI’s revised reporting of cross-border services.$q$,
 ARRAY['Transfer pricing and segmentation', 'India–Mauritius treaty on fund units', 'GST on corporate guarantees'],
 'https://res.cloudinary.com/ol9mrpjo/raw/upload/v1797360102/meridian/TAG_Meridian_November_2026.pdf', 4272572, 27,
 'https://res.cloudinary.com/ol9mrpjo/image/upload/pg_1,w_700,c_limit,q_auto,f_jpg/meridian/covers/tag-meridian-2026-11.jpg')
ON CONFLICT (issue_month) DO NOTHING;

-- 5. Seed: media content that was hard-coded on the Insights page --------------------------------
INSERT INTO public.media_items (kind, title, event_date, outlet, people, summary, link_url, link_label, photos, featured)
SELECT * FROM (VALUES
  ('article', $q$Borderless Algorithms, Bounded Margins: Is Cost-Plus Still Arm’s Length for India’s AI-Enabled GCCs?$q$, DATE '2026-09-01',
   'NIRC of ICAI E-Newsletter · September 2026', 'CA Gaurav Sharma, Managing Partner, TAG Group',
   'As AI shrinks headcount and moves real decision-making into Indian Global Capability Centres, a simple cost-plus return may no longer reflect what these centres contribute. Gaurav Sharma examines when the standard TNMM answer still holds — and when it does not.',
   '/insights/ai-gccs-cost-plus-arms-length', 'Read synopsis', ARRAY[]::text[], true),
  ('speaking', 'FTAs, Conflicts and Capital Flows: Key Challenges and Opportunities for India', DATE '2026-04-21',
   'Roundtable · Finance Club, School of Management, GD Goenka University — UID Auditorium', 'Gaurav Sharma, Partner, TAG Advisors — panellist',
   'Gaurav Sharma joined a panel with Dhruv Matta (Partner, Lakshmikumaran & Sridharan Attorneys), Karan Chopra (Partner, BDO India) and Manoj Kumar Upadhyay (Joint Director, NITI Aayog, Government of India). The discussion covered the India–EU FTA, shifting energy flows, and the impact of global conflicts on inflation, capital markets and economic growth — closing with practical advice for students on navigating uncertainty and building resilient careers.',
   'https://www.linkedin.com/posts/gdgoenkauniversity_gdgoenkauniversity-schoolofmanagement-activity-7452221845921021952-F9Cj', 'View on LinkedIn',
   ARRAY['/assets/photos/media/gd-goenka-2026-04/photo-6.jpg', '/assets/photos/media/gd-goenka-2026-04/photo-2.jpg', '/assets/photos/media/gd-goenka-2026-04/photo-3.jpg',
         '/assets/photos/media/gd-goenka-2026-04/photo-4.jpg', '/assets/photos/media/gd-goenka-2026-04/photo-5.jpg', '/assets/photos/media/gd-goenka-2026-04/photo-1.jpg'], false)
) AS v(kind, title, event_date, outlet, people, summary, link_url, link_label, photos, featured)
WHERE NOT EXISTS (SELECT 1 FROM public.media_items);

NOTIFY pgrst, 'reload schema';
