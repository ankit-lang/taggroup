import Link from 'next/link'
import { getMediaItems } from '@/actions/media.actions'
import { getLocale } from '@/lib/get-locale'
import { locales } from '@/data/locales'
import { MEDIA_KIND_KEYS, isMediaKind, kindLabel, localizeMedia, mediaMonth, type MediaItem } from '@/lib/media'

export const metadata = {
  title: 'Media | TAG Group',
  description: 'TAG Group in the media: press coverage, speaking engagements, published articles and recognition.',
}
export const revalidate = 60

const isExternal = (url: string) => /^https?:\/\//.test(url)

function Item({ item, locale, readMore }: { item: MediaItem; locale: string; readMore: string }) {
  return (
    <article className="media-event">
      <span className="eyebrow">
        {kindLabel(item.kind, locale, true)} · <time dateTime={item.event_date}>{mediaMonth(item.event_date, locale)}</time>
      </span>
      <h3 className="media-event-title">{item.title}</h3>
      {item.outlet && <p className="media-event-host">{item.outlet}</p>}
      {item.people && <p className="media-event-speaker">{item.people}</p>}
      {item.summary && <p className="media-event-summary">{item.summary}</p>}
      {item.photos.length > 0 && (
        <div className="media-event-photos">
          {item.photos.map(src => (
            <a key={src} href={src} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={item.title} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {item.link_url &&
        (isExternal(item.link_url) ? (
          <a className="link-arrow" href={item.link_url} target="_blank" rel="noopener noreferrer">{item.link_label || readMore} ↗</a>
        ) : (
          <Link className="link-arrow" href={item.link_url}>{item.link_label || readMore} →</Link>
        ))}
    </article>
  )
}

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams
  const kind = isMediaKind(type) ? type : null
  const locale = await getLocale()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = (path: string) => path.split('.').reduce((o: any, k: string) => o?.[k], locales[locale as keyof typeof locales]) || path

  const items = (await getMediaItems()).map(i => localizeMedia(i, locale))
  const featured = kind ? [] : items.filter(i => i.featured)
  const list = items.filter(i => (kind ? i.kind === kind : !i.featured))
  const present = MEDIA_KIND_KEYS.filter(k => items.some(i => i.kind === k))

  const check = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
  const cards = [
    { key: 'press', title: t('insights.press_title'), icon: <path d="M4 5h13v14H5a2 2 0 01-2-2V7M17 9h3v8a2 2 0 01-2 2M7 8h7M7 12h7M7 16h5" /> },
    { key: 'speak', title: t('insights.speak_title'), icon: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></> },
    { key: 'pub', title: t('insights.pub_title'), icon: <path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" /> },
    { key: 'rec', title: t('insights.rec_title'), icon: <path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 18l-5.8 3 1.1-6.5L2.6 9.8l6.5-.9z" /> },
  ]

  return (
    <>
      <section className="page-hero has-art">
        <div className="ph-art" aria-hidden="true" style={{ backgroundImage: "url('/assets/img/hero/insights.svg')" }}></div>
        <div className="container">
          <div className="breadcrumb"><Link href="/">{locale === 'ko' ? '홈' : 'Home'}</Link> / <span>{t('media_page.breadcrumb')}</span></div>
          <span className="eyebrow">{t('insights.tab_media')}</span>
          <h1>{t('insights.media_title')}</h1>
          <p>{t('insights.media_desc')} <a href="mailto:contact@taggroup.in" style={{ color: 'inherit', textDecoration: 'underline' }}>contact@taggroup.in</a>.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {present.length > 1 && (
            <div className="np-cats" style={{ marginBottom: 28 }}>
              <Link href="/media" scroll={false} className={`np-chip${!kind ? ' active' : ''}`}>{t('media_page.all')}</Link>
              {present.map(k => (
                <Link key={k} href={`/media?type=${k}`} scroll={false} className={`np-chip${kind === k ? ' active' : ''}`}>{kindLabel(k, locale)}</Link>
              ))}
            </div>
          )}

          {featured.map(item => (
            <div key={item.id} className="callout" style={{ marginBottom: 24 }}>
              <span className="eyebrow">{t('media_page.featured')} · {item.outlet || kindLabel(item.kind, locale)}</span>
              <h2 style={{ margin: '8px 0', fontSize: '1.3rem' }}>{item.title}</h2>
              {item.summary && <p style={{ margin: '0 0 14px' }}>{item.summary}{item.people && <> <em>{t('media_page.by')} {item.people}.</em></>}</p>}
              {item.link_url && (
                <div className="hero-actions">
                  <a className="btn btn-primary" href={item.link_url} {...(isExternal(item.link_url) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{item.link_label || t('media_page.read_more')}</a>
                </div>
              )}
            </div>
          ))}

          {list.map(item => <Item key={item.id} item={item} locale={locale} readMore={t('media_page.read_more')} />)}
          {items.length === 0 && <p className="np-empty">{t('media_page.empty')}</p>}

          <h2 style={{ fontSize: '1.4rem', margin: '48px 0 18px' }}>{t('media_page.how')}</h2>
          <div className="grid g-2">
            {cards.map(c => (
              <div key={c.key} className="card">
                <div className="card-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{c.icon}</svg></div>
                <h3>{c.title}</h3>
                <p>{t(`insights.media_cards.${c.key}_desc`)}</p>
                <div className="deliverables" style={{ marginTop: 8 }}>
                  {[1, 2, 3].map(n => <div key={n} className="deliverable">{check}<span>{t(`insights.media_cards.${c.key}_l${n}`)}</span></div>)}
                </div>
              </div>
            ))}
          </div>
          <div className="excl-note" style={{ marginTop: 26 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h0" /></svg>
            <span>{t('insights.excl_note')} <a href="mailto:contact@taggroup.in">contact@taggroup.in</a>.</span>
          </div>
        </div>
      </section>

      <section className="section section-alt"><div className="container"><div className="cta-band">
        <h2>{t('insights.cta_title')}</h2>
        <p>{t('insights.cta_desc')}</p>
        <div className="hero-actions">
          <a className="btn btn-white" href="mailto:contact@taggroup.in?subject=Media%20enquiry">{t('insights.cta_media')}</a>
          <Link className="btn btn-light" href="/publications">{t('media_page.pubs')}</Link>
        </div>
      </div></div></section>
    </>
  )
}
