import { getPublicationBySlug, getPublications } from '@/actions/publication.actions'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { htmlToExcerpt } from '@/lib/utils'
import { getLocale } from '@/lib/get-locale'
import { locales } from '@/data/locales'
import { localizePublication } from '@/lib/publication-i18n'

async function i18n() {
  const locale = await getLocale()
  const L = locales[locale as keyof typeof locales] ?? locales.en
  const lookup = (root: unknown, path: string) => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], root)
  const t = (path: string) => String(lookup(L, path) ?? lookup(locales.en, path) ?? path)
  const cat = (c: string | null | undefined) => t(`np.categories.${c || 'General'}`)
  return { locale, t, cat }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params
  const found = await getPublicationBySlug(resolvedParams.slug)
  if (!found) return { title: 'Publication Not Found' }
  const { locale } = await i18n()
  const publication = localizePublication(found, locale)

  return {
    title: locale === 'ko' && found.ko?.title ? publication.title : publication.meta_title || publication.title,
    description: publication.meta_description || htmlToExcerpt(publication.content, 160),
    keywords: publication.meta_keywords || 'TAG, Publications, Reports, Tax, Finance',
  }
}

export default async function PublicationDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params
  const found = await getPublicationBySlug(resolvedParams.slug)

  if (!found) {
    notFound()
  }
  const { locale, t, cat } = await i18n()
  const publication = localizePublication(found, locale)
  const tagOf = (key: string) => t(`insights.cards.${key}_tag`).split('·').pop()!.trim()
  const short = (s: string) => (s.length > 40 ? s.substring(0, 40) + '…' : s)

  // Fetch some latest publications for the "More insights" sidebar
  const recentPubs = (await getPublications({ search: '', category: 'All', sort: 'desc' })).map(p => localizePublication(p, locale))
  const moreInsights = recentPubs.filter(p => p.id !== publication.id).slice(0, 3)

  return (
    <>
      <section className="page-hero has-art">
        <div className="ph-art" aria-hidden="true" style={{"backgroundImage":"url('/assets/img/hero/insights.svg')"}}></div>
        <div className="container">
          <div className="breadcrumb">
            <Link href="/">{t('np.home')}</Link> / <Link href="/publications">{t('np.breadcrumb')}</Link> / <span>{cat(publication.category)}</span>
          </div>
          <span className="eyebrow">{cat(publication.category)}</span>
          <h1 style={{"maxWidth":"24ch"}}>{publication.title}</h1>
          <p>
            {new Date(publication.published_at || publication.created_at).toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { month: 'long', year: 'numeric' })}
            {/* You can add author fetching here if you expand the schema */}
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="svc-layout">
            <aside className="svc-nav">
              {publication.pdf_url && (
                <div className="side-card">
                  <h5>{t('np.download')}</h5>
                  <p className="lead-note">{t('np.d_download_desc')}</p>
                  <a className="btn btn-primary" href={publication.pdf_url} target="_blank" rel="noopener noreferrer" style={{"width":"100%","justifyContent":"center"}}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/></svg> 
                    {t('np.download_pdf')}
                  </a>
                </div>
              )}
              
              <div className="side-card" style={{"marginTop": publication.pdf_url ? "18px" : "0"}}>
                <h5>{t('np.d_author')}</h5>
                <a className="pmini" href="/people/gaurav">
                  <span className="pmini-av">GS</span>
                  <span className="pmini-info">
                    <strong>{t('np.d_author_name')}</strong>
                    <span>{t('np.d_author_role')}</span>
                  </span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                </a>
              </div>

              <div className="side-card" style={{"marginTop":"18px"}}>
                <h5>{t('np.d_more')}</h5>
                {moreInsights.length > 0 ? (
                  moreInsights.map(pub => (
                    <Link key={pub.id} className="pmini" href={`/publications/${pub.slug}`}>
                      <span className="pmini-av">{pub.title.substring(0, 2).toUpperCase()}</span>
                      <span className="pmini-info">
                        <strong>{short(pub.title)}</strong>
                        <span>{cat(pub.category)}</span>
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </Link>
                  ))
                ) : (
                  <>
                    <a className="pmini" href="/insights/uae-corporate-tax-indian-groups">
                      <span className="pmini-av">VT</span>
                      <span className="pmini-info">
                        <strong>{short(t('insights.cards.uae_title'))}</strong>
                        <span>{tagOf('uae')}</span>
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </a>
                    <a className="pmini" href="/insights/india-entry-2026-structure">
                      <span className="pmini-av">GS</span>
                      <span className="pmini-info">
                        <strong>{short(t('insights.cards.india_title'))}</strong>
                        <span>{tagOf('india')}</span>
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </a>
                    <a className="pmini" href="/insights/building-a-gcc-from-india">
                      <span className="pmini-av">KV</span>
                      <span className="pmini-info">
                        <strong>{short(t('insights.cards.gcc_title'))}</strong>
                        <span>{tagOf('gcc')}</span>
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </a>
                  </>
                )}
              </div>
            </aside>

            <div>
              {publication.image_url && (
                <div style={{"marginBottom":"32px"}}>
                  <figure className="photo r219" style={{ backgroundImage: `url('/assets/img/plates/advisory.svg')` }}>
                    <img src={publication.image_url} alt={publication.title} loading="lazy" />
                  </figure>
                </div>
              )}

              <div className="article-body">
                <div dangerouslySetInnerHTML={{ __html: publication.content.replace(/\n/g, '<br/>') }} />
              </div>

              <div className="excl-note" style={{"marginTop":"26px"}}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h0"/></svg>
                <span>{t('np.d_note')}</span>
              </div>

              <div className="cta-band" style={{"marginTop":"34px"}}>
                <h2>{t('np.d_cta_title')}</h2>
                <p>{t('np.d_cta_desc')}</p>
                <div className="hero-actions">
                  <a className="btn btn-white" href="#" data-newsletter>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg> {t('np.subscribe')}
                  </a>
                  <a className="btn btn-light" href="mailto:contact@taggroup.in">{t('np.d_contact')}</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
