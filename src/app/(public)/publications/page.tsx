import Link from 'next/link'
import { Calendar, Download, FileText } from 'lucide-react'
import { getPublications } from '@/actions/publication.actions'
import { getMeridianIssues } from '@/actions/meridian.actions'
import { htmlToExcerpt } from '@/lib/utils'
import { fileSize, issueYear, localizeIssue, monthLabel, yearZipHref } from '@/lib/meridian'
import { getLocale } from '@/lib/get-locale'
import { localizePublication } from '@/lib/publication-i18n'
import { locales } from '@/data/locales'

export const metadata = {
  title: 'Newsletters & Publications | TAG Group',
  description: 'Meridian, TAG Group’s monthly Tax & Regulatory newsletter, alongside our reports, papers and downloadable publications.',
}
export const revalidate = 60

const CATEGORIES = ['All', 'Direct Tax', 'Indirect Tax', 'International Tax', 'M&A', 'Startup Ecosystem', 'Regulatory Updates', 'Geopolitics', 'General']

export default async function NewslettersAndPublicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string; year?: string }>
}) {
  const sp = await searchParams
  const search = sp?.search || ''
  const category = sp?.category || 'All'

  const locale = await getLocale()
  const L = locales[locale as keyof typeof locales] ?? locales.en
  const lookup = (root: unknown, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], root)
  const t = (path: string, vars: Record<string, string | number> = {}) => {
    const raw = lookup(L, path) ?? lookup(locales.en, path) ?? path
    return String(raw).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
  }
  const dateLocale = locale === 'ko' ? 'ko-KR' : 'en-GB'

  const [rawPublications, rawIssues] = await Promise.all([getPublications({ search, category }), getMeridianIssues()])
  const publications = rawPublications.map(p => localizePublication(p, locale))
  const issues = rawIssues.map(i => localizeIssue(i, locale))

  // Meridian: one year at a time (newest by default); the latest issue is featured.
  const years = [...new Set(issues.map(i => issueYear(i.issue_month)))].sort((a, b) => b - a)
  const year = years.includes(Number(sp?.year)) ? Number(sp?.year) : years[0]
  const ofYear = issues.filter(i => issueYear(i.issue_month) === year)
  const [latest, ...rest] = ofYear

  const query = (patch: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams()
    const all = { year: sp?.year, category: category !== 'All' ? category : undefined, search: search || undefined, ...patch }
    for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== '') q.set(k, String(v))
    const s = q.toString()
    return `/publications${s ? `?${s}` : ''}`
  }

  return (
    <>
      <section className="page-hero has-art">
        <div className="ph-art" aria-hidden="true" style={{ backgroundImage: "url('/assets/img/hero/insights.svg')" }}></div>
        <div className="container">
          <div className="breadcrumb"><Link href="/">{t('np.home')}</Link> / <span>{t('np.breadcrumb')}</span></div>
          <span className="eyebrow">{t('np.eyebrow')}</span>
          <h1>{t('np.title')}</h1>
          <p>{t('np.desc')}</p>
        </div>
      </section>

      <section className="section">
        <div className="container np-split">
          {/* ── Left: Meridian monthly newsletter ── */}
          <div className="np-col" id="newsletters">
            <div className="np-head">
              <span className="eyebrow">{t('np.mer_eyebrow')}</span>
              <h2>{t('np.mer_title')}</h2>
              <p>{t('np.mer_desc')}</p>
            </div>

            {issues.length === 0 ? (
              <p className="np-empty">{t('np.mer_empty')}</p>
            ) : (
              <>
                <div className="np-yearbar">
                  <div className="np-years" role="tablist" aria-label={t('np.year')}>
                    {years.map(y => (
                      <Link key={y} href={query({ year: y })} scroll={false} role="tab" aria-selected={y === year} className={`np-chip${y === year ? ' active' : ''}`}>{y}</Link>
                    ))}
                  </div>
                  <a className="btn btn-ghost np-zip" href={yearZipHref(year)}>
                    <Download style={{ width: 15, height: 15 }} /> {t('np.download_year', { year, n: ofYear.length, issues: t(ofYear.length === 1 ? 'np.issue' : 'np.issues') })}
                  </a>
                </div>

                {latest && (
                  <article className="mer-feature">
                    <a href={latest.pdf_url} target="_blank" rel="noopener noreferrer" className="mer-cover" aria-label={t('np.open_pdf', { month: monthLabel(latest.issue_month, locale) })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {latest.cover_url ? <img src={latest.cover_url} alt={t('np.cover_alt', { month: monthLabel(latest.issue_month, locale) })} /> : <FileText />}
                    </a>
                    <div className="mer-body">
                      <span className="ic-tag">{year === years[0] ? t('np.latest') : t('np.last_of', { year })}</span>
                      <h3>{monthLabel(latest.issue_month, locale)}</h3>
                      {latest.coverage && <p className="mer-coverage">{latest.coverage}</p>}
                      {latest.summary && <p className="mer-summary">{latest.summary}</p>}
                      {latest.highlights.length > 0 && (
                        <ul className="mer-highlights">{latest.highlights.map(h => <li key={h}>{h}</li>)}</ul>
                      )}
                      <div className="mer-actions">
                        <a className="btn btn-primary" href={latest.pdf_url} target="_blank" rel="noopener noreferrer" download>
                          <Download style={{ width: 15, height: 15 }} /> {t('np.download_pdf')}
                        </a>
                        <span className="mer-meta">{[fileSize(latest.pdf_bytes), latest.page_count && `${latest.page_count} ${t('np.pages')}`].filter(Boolean).join(' · ')}</span>
                      </div>
                    </div>
                  </article>
                )}

                {rest.length > 0 && (
                  <div className="mer-grid">
                    {rest.map(i => (
                      <a key={i.id} className="mer-card" href={i.pdf_url} target="_blank" rel="noopener noreferrer" download>
                        <span className="mer-thumb">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {i.cover_url ? <img src={i.cover_url} alt={t('np.cover_alt', { month: monthLabel(i.issue_month, locale) })} loading="lazy" /> : <FileText />}
                        </span>
                        <span className="mer-card-title">{monthLabel(i.issue_month, locale)}</span>
                        <span className="mer-card-dl"><Download style={{ width: 13, height: 13 }} /> PDF{i.pdf_bytes ? ` · ${fileSize(i.pdf_bytes)}` : ''}</span>
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="np-subscribe">
              <strong>{t('np.sub_title')}</strong>
              <p>{t('np.sub_desc')}</p>
              <a className="btn btn-primary" href="#" data-newsletter="both">{t('np.subscribe')}</a>
            </div>
          </div>

          {/* ── Right: publications ── */}
          <div className="np-col" id="publications">
            <div className="np-head">
              <span className="eyebrow">{t('np.pub_eyebrow')}</span>
              <h2>{t('np.pub_title')}</h2>
            </div>

            <form action="/publications" className="np-search">
              {sp?.year && <input type="hidden" name="year" value={sp.year} />}
              <input type="hidden" name="category" value={category} />
              <input name="search" defaultValue={search} placeholder={t('np.search_ph')} aria-label={t('np.search_ph')} />
              <button type="submit" className="btn btn-primary">{t('np.search')}</button>
            </form>
            <div className="np-cats">
              {CATEGORIES.map(cat => (
                <Link key={cat} href={query({ category: cat === 'All' ? undefined : cat })} scroll={false} className={`np-chip${category === cat ? ' active' : ''}`}>{cat === 'All' ? t('np.all') : t(`np.categories.${cat}`)}</Link>
              ))}
            </div>

            {publications.length > 0 ? (
              <div className="pub-list">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {publications.map((pub: any) => (
                  <article key={pub.id} className="pub-row">
                    {pub.image_url && (
                      <Link href={`/publications/${pub.slug}`} className="pub-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={pub.image_url} alt="" loading="lazy" />
                      </Link>
                    )}
                    <div className="pub-body">
                      <span className="ic-tag">{t(`np.categories.${pub.category || 'General'}`)}</span>
                      <h3><Link href={`/publications/${pub.slug}`}>{pub.title}</Link></h3>
                      <p>{htmlToExcerpt(pub.content, 220)}</p>
                      <div className="pub-foot">
                        <span><Calendar style={{ width: 13, height: 13 }} /> {new Date(pub.published_at || pub.created_at).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        {pub.pdf_url ? (
                          <a href={pub.pdf_url} target="_blank" rel="noopener noreferrer" className="link-arrow"><Download style={{ width: 13, height: 13 }} /> {t('np.download')}</a>
                        ) : (
                          <Link href={`/publications/${pub.slug}`} className="link-arrow">{t('np.read')} →</Link>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="np-empty">
                <p>{t('np.no_pubs')}</p>
                <Link href="/publications" className="btn btn-ghost">{t('np.clear')}</Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  )
}
