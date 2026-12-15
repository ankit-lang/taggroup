import React from 'react';
import Link from 'next/link';
import { getPublishedBriefings } from '@/actions/briefing.actions';
import { formatBriefingDate } from '@/lib/briefing/schema';
import { NIRC_AI_GCC_ARTICLE as nirc } from '@/data/featured-publications';
import { getLocale } from '@/lib/get-locale';
import { locales } from '@/data/locales';

export const revalidate = 60; // Revalidate every 60 seconds

export default async function Page() {
  const [latestBriefing] = await getPublishedBriefings(1);
  const locale = await getLocale();
  const t = (path: string) => path.split('.').reduce((obj: any, key: string) => obj?.[key], locales[locale as keyof typeof locales]) || path;

  return (
    <>
      <section className="page-hero has-art"><div className="ph-art" aria-hidden="true" style={{ "backgroundImage": "url('/assets/img/hero/insights.svg')" }}></div>
        <div className="container">
          <div className="breadcrumb"><a href="/index">Home</a> / <span>{t("header.insights")}</span></div>
          <span className="eyebrow">{t("header.insights")}</span>
          <h1>{t("insights.hero_title")}</h1>
          <p>{t("insights.hero_desc")}</p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <div id="tab-insights">
            {latestBriefing && (
              <div className="callout" style={{ "margin": "34px 0 0" }}>
                <span className="eyebrow">TAG Daily Briefing · {latestBriefing.ref}</span>
                <h2 style={{ "fontSize": "1.5rem", "margin": "8px 0" }}>{formatBriefingDate(latestBriefing.briefing_date)}</h2>
                <ul style={{ "margin": "0 0 14px", "paddingLeft": "18px" }}>
                  {latestBriefing.content.executive_summary.slice(0, 4).map((s: string, i: number) => <li key={i} style={{ "marginBottom": "6px" }}>{s}</li>)}
                </ul>
                <div className="hero-actions">
                  <a className="btn btn-primary" href={`/insights/briefings/${latestBriefing.slug}`}>Read today’s briefing</a>
                  <a className="btn btn-ghost" href="/insights/briefings">All briefings</a>
                </div>
              </div>
            )}
            <div style={{ "margin": "34px 0 8px" }}><h2 style={{ "fontSize": "1.5rem" }}>{t("insights.latest_title")}</h2>
              <p className="lead" style={{ "marginTop": "6px" }}>{t("insights.latest_desc")}</p></div>
            <div className="grid g-3" style={{ "marginTop": "20px" }}>
              <div className="insight-card reveal">
                <figure className="photo r169 ic-thumb" style={{ "backgroundImage": "url('/assets/img/plates/advisory.svg')" }}></figure>
                <span className="ic-tag">In the press · {nirc.tag}</span>
                <div className="ic-meta">{nirc.issue} &middot; {nirc.publication}</div>
                <h3>{nirc.title}</h3>
                <p>{nirc.teaser}</p>
                <div className="ic-actions">
                  <a className="link-arrow" href={`/insights/${nirc.slug}`}>Read synopsis <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                  <a className="link-arrow" href={nirc.url} target="_blank" rel="noopener noreferrer">Full article ↗</a>
                </div>
              </div>

              <div className="insight-card reveal">
                <figure className="photo r169 ic-thumb" style={{ "backgroundImage": "url('/assets/img/plates/advisory.svg')" }}><img src="/assets/photos/insights/global-tp-defensible-file.jpg" alt="Building a defensible multi-country transfer-pricing file" loading="lazy" /></figure>
                <span className="ic-tag">{t("insights.cards.tp_tag")}</span>
                <div className="ic-meta">{t("insights.cards.tp_meta")}</div>
                <h3>{t("insights.cards.tp_title")}</h3>
                <p>{t("insights.cards.tp_desc")}</p>
                <div className="ic-actions">
                  <a className="link-arrow" href="/insights/global-tp-defensible-file">{t("insights.read")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                  <a className="link-arrow" href="/assets/insight-pdfs/global-tp-defensible-file.pdf" download><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" /></svg> PDF</a>
                </div>
              </div>
              <div className="insight-card reveal">
                <figure className="photo r169 ic-thumb" style={{ "backgroundImage": "url('/assets/img/plates/city-uae.svg')" }}><img src="/assets/photos/insights/uae-corporate-tax-indian-groups.jpg" alt="UAE Corporate Tax: what Indian groups must plan for" loading="lazy" /></figure>
                <span className="ic-tag">{t("insights.cards.uae_tag")}</span>
                <div className="ic-meta">{t("insights.cards.uae_meta")}</div>
                <h3>{t("insights.cards.uae_title")}</h3>
                <p>{t("insights.cards.uae_desc")}</p>
                <div className="ic-actions">
                  <a className="link-arrow" href="/insights/uae-corporate-tax-indian-groups">{t("insights.read")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                  <a className="link-arrow" href="/assets/insight-pdfs/uae-corporate-tax-indian-groups.pdf" download><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" /></svg> PDF</a>
                </div>
              </div>
              <div className="insight-card reveal">
                <figure className="photo r169 ic-thumb" style={{ "backgroundImage": "url('/assets/img/plates/city-india.svg')" }}><img src="/assets/photos/insights/india-entry-2026-structure.jpg" alt="India entry in 2026: choosing the right structure" loading="lazy" /></figure>
                <span className="ic-tag">{t("insights.cards.india_tag")}</span>
                <div className="ic-meta">{t("insights.cards.india_meta")}</div>
                <h3>{t("insights.cards.india_title")}</h3>
                <p>{t("insights.cards.india_desc")}</p>
                <div className="ic-actions">
                  <a className="link-arrow" href="/insights/india-entry-2026-structure">{t("insights.read")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                  <a className="link-arrow" href="/assets/insight-pdfs/india-entry-2026-structure.pdf" download><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" /></svg> PDF</a>
                </div>
              </div>
              <div className="insight-card reveal">
                <figure className="photo r169 ic-thumb" style={{ "backgroundImage": "url('/assets/img/plates/office.svg')" }}><img src="/assets/photos/insights/building-a-gcc-from-india.jpg" alt="Setting up a Global Capability Centre from India" loading="lazy" /></figure>
                <span className="ic-tag">{t("insights.cards.gcc_tag")}</span>
                <div className="ic-meta">{t("insights.cards.gcc_meta")}</div>
                <h3>{t("insights.cards.gcc_title")}</h3>
                <p>{t("insights.cards.gcc_desc")}</p>
                <div className="ic-actions">
                  <a className="link-arrow" href="/insights/building-a-gcc-from-india">{t("insights.read")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                  <a className="link-arrow" href="/assets/insight-pdfs/building-a-gcc-from-india.pdf" download><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6" /></svg> PDF</a>
                </div>
              </div>
            </div>

            <div style={{ "margin": "52px 0 8px" }}><h2 style={{ "fontSize": "1.5rem" }}>{t("insights.sub_title")}</h2>
              <p className="lead" style={{ "marginTop": "6px" }}>{t("insights.sub_desc")}</p></div>
            <div className="grid g-2" style={{ "marginTop": "20px" }}>
              <div className="card reveal" style={{ "display": "flex", "flexDirection": "column" }}>
                <div className="card-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg></div>
                <span className="ic-tag">{t("insights.newsletters.cg_freq")}</span>
                <h3 style={{ "margin": "6px 0 10px", "fontSize": "1.15rem" }}>{t("insights.newsletters.cg_title")}</h3>
                <p style={{ "flex": "1" }}>{t("insights.newsletters.cg_desc")}</p>
                <a className="btn btn-ghost" href="#" data-newsletter="capital_growth" style={{ "marginTop": "6px" }}>{t("insights.subscribe_btn")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
              </div>
              <div className="card reveal" style={{ "display": "flex", "flexDirection": "column" }}>
                <div className="card-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h13v14H5a2 2 0 01-2-2V7M17 9h3v8a2 2 0 01-2 2M7 8h7M7 12h7M7 16h5" /></svg></div>
                <span className="ic-tag">{t("insights.newsletters.tf_freq")}</span>
                <h3 style={{ "margin": "6px 0 10px", "fontSize": "1.15rem" }}>{t("insights.newsletters.tf_title")}</h3>
                <p style={{ "flex": "1" }}>{t("insights.newsletters.tf_desc")}</p>
                <a className="btn btn-ghost" href="#" data-newsletter="tax_finance" style={{ "marginTop": "6px" }}>{t("insights.subscribe_btn")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
              </div>
            </div>
            <div className="center" style={{ "marginTop": "30px" }}><a className="btn btn-primary" href="#" data-newsletter="both">{t("insights.sub_all")} <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a></div>
          </div>

          <div className="callout" style={{ "margin": "40px 0 0" }}>
            <span className="eyebrow">{t("insights.tab_media")}</span>
            <h3 style={{ "margin": "8px 0 8px", "fontSize": "1.2rem" }}>{t("insights.media_title")}</h3>
            <p style={{ "margin": "0 0 14px" }}>{t("insights.media_desc")}</p>
            <div className="hero-actions">
              <Link className="btn btn-primary" href="/media">{t("media_page.visit")}</Link>
              <Link className="btn btn-ghost" href="/publications">{t("media_page.pubs")}</Link>
            </div>
          </div>
        </div>
      </section>
      <section className="section section-alt"><div className="container"><div className="cta-band">
        <h2>{t("insights.cta_title")}</h2>
        <p>{t("insights.cta_desc")}</p>
        <div className="hero-actions"><a className="btn btn-white" href="#" data-newsletter><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg> Subscribe</a><a className="btn btn-light" href="mailto:contact@taggroup.in?subject=Media%20enquiry">{t("insights.cta_media")}</a></div>
      </div></div></section>
    </>
  );
}
