'use client'

import Link from 'next/link'
import { useI18n } from '@/lib/i18n'
import { localizeIssue, monthLabel, type MeridianIssue } from '@/lib/meridian'

const Arrow = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)

/** Home page: the three newest Meridian issues (each opens its PDF) + a link to all newsletters. */
export function LatestMeridian({ issues }: { issues: MeridianIssue[] }) {
  const { t, locale } = useI18n()
  if (!issues.length) return null
  const list = issues.slice(0, 3).map(i => localizeIssue(i, locale))

  return (
    <section className="section home-meridian">
      <div className="container">
        <div className="hm-head reveal">
          <div>
            <span className="eyebrow">{t('home.mer_eyebrow')}</span>
            <h2>{t('home.mer_title')}</h2>
            <p className="lead">{t('home.mer_lead')}</p>
          </div>
          <Link className="btn btn-ghost hm-all-top" href="/publications#newsletters">{t('home.mer_all')} <Arrow /></Link>
        </div>

        <div className="hm-grid">
          {list.map((i, n) => (
            <a key={i.id} className="hm-card reveal" href={i.pdf_url} target="_blank" rel="noopener noreferrer" aria-label={`${t('home.mer_read')}: Meridian ${monthLabel(i.issue_month, locale)}`}>
              <span className="hm-cover">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.cover_url && <img src={i.cover_url} alt="" loading="lazy" />}
                {n === 0 && <span className="hm-badge">{t('home.mer_new')}</span>}
              </span>
              <span className="hm-body">
                <span className="ic-tag">{monthLabel(i.issue_month, locale)}</span>
                {i.highlights.length > 0 ? (
                  <ul className="hm-highlights">{i.highlights.slice(0, 3).map(h => <li key={h}>{h}</li>)}</ul>
                ) : (
                  i.summary && <span className="hm-summary">{i.summary}</span>
                )}
                <span className="link-arrow">{t('home.mer_read')} <Arrow /></span>
              </span>
            </a>
          ))}
        </div>

        <div className="hm-foot">
          <Link className="btn btn-primary" href="/publications#newsletters">{t('home.mer_all')} <Arrow /></Link>
        </div>
      </div>
    </section>
  )
}
