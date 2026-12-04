import { Briefing, EDITIONS, formatBriefingDate, groupItems, type EditionKey } from './schema'
import { FRIDAY_HEADER_JPG, NEWSLETTER_LOGO_PNG, TUESDAY_HEADER_JPG } from './edition-assets'

const NAVY = '#1a2332'
const GOLD = '#c9a84c'
const INK = '#1f2937'
const MUTED = '#6b7280'
const RULE = '#e5e7eb'
const FONT = "Georgia, 'Times New Roman', serif"
const SANS = "Arial, Helvetica, sans-serif"

function esc(s: string | null | undefined) {
  return (s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function paragraphs(text: string, style: string) {
  return text
    .split(/\n{2,}/)
    .map(p => `<p style="${style}">${esc(p.trim())}</p>`)
    .join('')
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://taggroup.in').replace(/\/$/, '')
}

/**
 * Renders a briefing as a self-contained, table-based HTML e-mail
 * (inline styles only so it survives Gmail / Outlook).
 * `unsubscribeUrl` is per-recipient; pass null for previews.
 */
export function renderBriefingEmail(b: Briefing, opts: RenderOpts) {
  if (b.edition) return renderEditionEmail(b, b.edition, opts)
  const sections = groupItems(b.items)

  const summary = b.executive_summary
    .map(
      (s, i) => `
      <tr>
        <td valign="top" style="width:28px;padding:6px 0;font:700 15px ${SANS};color:${GOLD};">${i + 1}</td>
        <td style="padding:6px 0;font:15px/1.55 ${SANS};color:${INK};">${esc(s)}</td>
      </tr>`
    )
    .join('')

  const body = sections
    .map(section => {
      const groups = section.groups
        .map(group => {
          const sub = group.subsection
            ? `<tr><td style="padding:18px 0 4px;font:700 11px ${SANS};letter-spacing:1.5px;color:${GOLD};text-transform:uppercase;">${esc(group.subsection)}</td></tr>`
            : ''
          const items = group.items
            .map(({ n, item }) => {
              const source = item.source_url
                ? `<a href="${esc(item.source_url)}" style="color:${NAVY};font-weight:700;text-decoration:none;">${esc(item.source_label)} &rarr;</a>`
                : `<span style="color:${NAVY};font-weight:700;">${esc(item.source_label)}</span>`
              return `
              <tr><td style="padding:14px 0 18px;border-bottom:1px solid ${RULE};">
                <div style="font:700 12px ${SANS};color:${MUTED};letter-spacing:.5px;">${String(n).padStart(2, '0')} &nbsp;·&nbsp; ${esc(item.category)}</div>
                <h3 style="margin:6px 0 10px;font:700 19px/1.3 ${FONT};color:${NAVY};">${esc(item.title)}</h3>
                ${paragraphs(item.body, `margin:0 0 12px;font:15px/1.6 ${SANS};color:${INK};`)}
                ${item.why_it_matters ? `<p style="margin:0 0 10px;font:15px/1.6 ${SANS};color:${INK};"><strong style="color:${NAVY};">Why It Matters:</strong> ${esc(item.why_it_matters)}</p>` : ''}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;"><tr>
                  <td style="background:#faf6ea;border-left:3px solid ${GOLD};padding:10px 14px;font:15px/1.6 ${SANS};color:${INK};">
                    <strong style="color:${NAVY};">TAG Action Point:</strong> ${esc(item.action_point)}
                  </td>
                </tr></table>
                <p style="margin:0;font:13px ${SANS};color:${MUTED};">Source: ${source}</p>
              </td></tr>`
            })
            .join('')
          return sub + items
        })
        .join('')

      return `
      <tr><td style="padding:28px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="padding-bottom:6px;border-bottom:2px solid ${NAVY};font:700 20px ${FONT};color:${NAVY};">${esc(section.title)}</td></tr>
          ${groups}
        </table>
      </td></tr>`
    })
    .join('')

  const unsubscribe = opts.unsubscribeUrl
    ? ` &nbsp;|&nbsp; <a href="${esc(opts.unsubscribeUrl)}" style="color:#9ca3af;">Unsubscribe</a>`
    : ''

  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TAG Daily Briefing</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;">

  <tr><td style="padding:10px 32px;background:#ffffff;font:12px ${SANS};color:${MUTED};text-align:right;">
    <a href="${esc(opts.webUrl)}" style="color:${MUTED};">View in browser</a>
  </td></tr>

  <tr><td style="background:${NAVY};padding:28px 32px;">
    <div style="font:700 13px ${SANS};letter-spacing:3px;color:${GOLD};">TAG</div>
    <div style="margin-top:6px;font:700 30px/1.15 ${FONT};color:#ffffff;">TAG Daily Briefing</div>
    <div style="margin-top:6px;font:700 11px ${SANS};letter-spacing:2px;color:${GOLD};">BOARDROOM BRIEF &nbsp;·&nbsp; GLOBAL CITY NETWORK</div>
    <div style="margin-top:14px;font:13px/1.5 ${SANS};color:#d1d5db;">${esc(formatBriefingDate(b.date))} &nbsp;|&nbsp; ${b.topics.map(esc).join(' · ')}</div>
    <div style="margin-top:4px;font:12px ${SANS};color:#9ca3af;">${esc(b.ref)}</div>
  </td></tr>

  <tr><td style="padding:28px 32px 0;">
    <div style="font:700 20px ${FONT};color:${NAVY};padding-bottom:6px;border-bottom:2px solid ${NAVY};">Executive Summary</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;">${summary}</table>
  </td></tr>

  ${body}

  ${b.key_considerations ? `<tr><td style="padding:28px 32px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="background:${NAVY};padding:20px 22px;">
        <div style="font:700 16px ${FONT};color:${GOLD};margin-bottom:8px;">Key Business Considerations</div>
        ${paragraphs(b.key_considerations, `margin:0;font:15px/1.6 ${SANS};color:#e5e7eb;`)}
      </td>
    </tr></table>
  </td></tr>` : ''}

  <tr><td style="padding:0 32px 24px;font:12px/1.6 ${SANS};color:${MUTED};">
    <p style="margin:0 0 12px;font-weight:700;color:${NAVY};">International Presence &nbsp;|&nbsp; UAE &nbsp;|&nbsp; Singapore &nbsp;|&nbsp; Mauritius &nbsp;|&nbsp; Hong Kong</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td valign="top" style="width:33%;padding-right:10px;font:12px/1.6 ${SANS};color:${MUTED};"><strong style="color:${INK};">Gurgaon — Sector 15</strong><br>745-P, Lower Ground Floor<br>Sector 15-B, Gurgaon – 122001</td>
      <td valign="top" style="width:33%;padding-right:10px;font:12px/1.6 ${SANS};color:${MUTED};"><strong style="color:${INK};">Gurgaon — Digital Greens</strong><br>18-08, Tower B, Emaar Digital Greens<br>Golf Course Extension Road<br>Gurgaon – 122102</td>
      <td valign="top" style="font:12px/1.6 ${SANS};color:${MUTED};"><strong style="color:${INK};">Key Contact</strong><br>Gaurav Sharma, Partner<br>+91 88607 16777<br><a href="mailto:gaurav@tagadvisors.in" style="color:${NAVY};">gaurav@tagadvisors.in</a><br><a href="mailto:contact@taggroup.in" style="color:${NAVY};">contact@taggroup.in</a></td>
    </tr></table>
    <p style="margin:18px 0 0;padding-top:14px;border-top:1px solid ${RULE};font:11px/1.6 ${SANS};color:#9ca3af;">
      This briefing is prepared from publicly available information for general client knowledge and benefit. It does not constitute legal, tax, regulatory, investment or transaction advice. Facts and implications should be independently assessed against the circumstances of each matter before action is taken.
    </p>
    <p style="margin:10px 0 0;font:11px ${SANS};color:#9ca3af;">You are receiving this because you subscribed to TAG Insights.${unsubscribe}</p>
  </td></tr>

</table>
</td></tr></table>
</body></html>`
}

// ── Weekly editions: "Boardroom Brief" design from the client's recovery kit ──

type RenderOpts = {
  webUrl: string
  unsubscribeUrl: string | null
  /** 'cid' = inline attachments (real e-mails, pair with briefingEmailAttachments); 'url' = hosted copies (previews). */
  images?: 'cid' | 'url'
  /** Small notice bar at the very top, e.g. for test sends. */
  banner?: string
}

const B_NAVY = '#13243d'
const B_GOLD = '#b08d43'
const B_WARM = '#f8f6f0'
const B_RULE = '#dfe3e8'
const B_TEXT = '#13243d'

/** Inline images for an edition e-mail (logo + that edition's hero banner). */
export function briefingEmailAttachments(b: Briefing) {
  if (!b.edition) return []
  return [
    { filename: 'tag-signature-logo.png', content: Buffer.from(NEWSLETTER_LOGO_PNG, 'base64'), contentType: 'image/png', cid: 'tag-signature-logo' },
    {
      filename: EDITIONS[b.edition].header,
      content: Buffer.from(b.edition === 'tax_finance' ? TUESDAY_HEADER_JPG : FRIDAY_HEADER_JPG, 'base64'),
      contentType: 'image/jpeg',
      cid: 'tag-hero',
    },
  ]
}

function renderEditionEmail(b: Briefing, edition: EditionKey, opts: RenderOpts) {
  const ed = EDITIONS[edition]
  const cid = opts.images === 'cid'
  const logo = cid ? 'cid:tag-signature-logo' : `${siteUrl()}/assets/newsletter/tag-signature-logo.png`
  const hero = cid ? 'cid:tag-hero' : `${siteUrl()}/assets/newsletter/${ed.header}`
  const sections = groupItems(b.items)

  const summary = b.executive_summary
    .slice(0, 4)
    .map(
      (s, i) =>
        `<tr><td width="24" valign="top" style="color:${B_GOLD};font-weight:bold;padding:3px 0;font-family:${SANS};">${i + 1}</td><td style="font:13px/1.5 ${SANS};color:${B_TEXT};padding:3px 0;">${esc(s)}</td></tr>`
    )
    .join('')

  const body = sections
    .map(section => {
      const groups = section.groups
        .map(group => {
          const sub = group.subsection
            ? `<tr><td style="padding:14px 24px 5px;"><div style="font:bold 12px ${SANS};color:${B_GOLD};text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid ${B_RULE};padding-bottom:7px;">${esc(group.subsection)}</div></td></tr>`
            : ''
          const items = group.items
            .map(({ n, item }) => {
              const source = item.source_url
                ? `<a href="${esc(item.source_url)}" style="color:#7b642f;text-decoration:none;">Source: ${esc(item.source_label)} &rarr;</a>`
                : `<span style="color:#7b642f;">Source: ${esc(item.source_label)}</span>`
              const paras = item.body
                .split(/\n{2,}/)
                .map(p => `<div style="font:13px/1.58 ${SANS};color:${B_TEXT};margin:0 0 6px;">${esc(p.trim())}</div>`)
                .join('')
              return `<tr><td style="padding:7px 24px 18px;">
    <div style="background:${B_WARM};border-left:4px solid ${B_GOLD};padding:8px 10px;color:${B_NAVY};font:bold 12px ${SANS};"><span style="color:${B_GOLD};font-size:14px;">${String(n).padStart(2, '0')}</span>&nbsp;&nbsp;&middot;&nbsp;&nbsp;${esc(item.category)}</div>
    <div style="font-family:Georgia,'Times New Roman',serif;font-size:19px;line-height:24px;color:${B_NAVY};margin:11px 0 8px;">${esc(item.title)}</div>
    ${paras}
    <div style="font:13px/1.55 ${SANS};color:${B_TEXT};margin-top:8px;"><b style="color:${B_NAVY};">Action Point:</b> ${esc(item.action_point)}</div>
    <div style="font:11px ${SANS};margin-top:9px;">${source}</div>
  </td></tr>`
            })
            .join('')
          return sub + items
        })
        .join('')
      return `<tr><td style="background:${B_NAVY};border-top:4px solid ${B_GOLD};padding:11px 24px;color:#ffffff;font:bold 17px ${SANS};">${esc(section.title)}</td></tr>${groups}`
    })
    .join('')

  const key = b.key_considerations
    ? `<tr><td style="padding:6px 24px 20px;"><div style="border-top:2px solid ${B_GOLD};padding-top:12px;">
    <div style="font:700 16px Georgia,'Times New Roman',serif;color:${B_NAVY};margin-bottom:6px;">Key Business Considerations</div>
    ${b.key_considerations.split(/\n{2,}/).map(p => `<div style="font:13px/1.55 ${SANS};color:${B_TEXT};margin:0 0 6px;">${esc(p.trim())}</div>`).join('')}
  </div></td></tr>`
    : ''

  const notice = opts.banner
    ? `<tr><td style="padding:10px 24px;background:#fff7e0;color:#63532f;font:12px ${SANS};border-bottom:1px solid #ecdcae;">${esc(opts.banner)}</td></tr>`
    : ''
  const unsubscribe = opts.unsubscribeUrl
    ? ` &nbsp;|&nbsp; <a href="${esc(opts.unsubscribeUrl)}" style="color:#6b7280;">Unsubscribe</a>`
    : ''
  const browser = opts.webUrl && opts.webUrl !== '#' ? ` &nbsp;|&nbsp; <a href="${esc(opts.webUrl)}" style="color:#6b7280;">View online</a>` : ''

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(ed.masthead)}</title></head>
<body style="margin:0;padding:0;background:#eef1f4;font-family:${SANS};color:${B_TEXT};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef1f4;"><tr><td align="center" style="padding:22px 10px;">
<table role="presentation" width="680" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:680px;background:#ffffff;border-collapse:collapse;">
  ${notice}
  <tr><td style="padding:19px 24px 16px;border-top:5px solid ${B_GOLD};">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
      <td width="145" valign="middle"><img src="${logo}" width="134" height="64" alt="TAG" style="display:block;border:0;width:134px;height:64px;"></td>
      <td align="right" valign="middle"><div style="font:700 28px Georgia,'Times New Roman',serif;color:${B_NAVY};line-height:1.1;">${esc(ed.masthead)}</div><div style="font:700 10px ${SANS};letter-spacing:1.5px;color:${B_GOLD};margin-top:5px;">BOARDROOM BRIEF</div></td>
    </tr></table>
  </td></tr>
  <tr><td><img src="${hero}" width="680" height="162" alt="${esc(ed.headerAlt)}" style="display:block;border:0;width:100%;max-width:680px;height:auto;"></td></tr>
  <tr><td style="padding:18px 24px 17px;border-bottom:1px solid ${B_RULE};">
    <div style="font-size:12px;color:#5f6b79;line-height:1.5;">${esc(formatBriefingDate(b.date))} &nbsp;|&nbsp; ${b.topics.map(esc).join(' &middot; ')}</div>
    <div style="font-size:11px;color:${B_NAVY};font-weight:bold;margin-top:5px;">${esc(b.ref)}</div>
  </td></tr>
  <tr><td style="padding:19px 24px 17px;">
    <div style="font:700 18px Georgia,'Times New Roman',serif;color:${B_NAVY};margin-bottom:10px;">Executive Summary</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${summary}</table>
  </td></tr>
  ${body}
  ${key}
  <tr><td style="background:${B_NAVY};padding:10px 16px;text-align:center;font:11px ${SANS};color:#ffffff;"><span style="color:${B_GOLD};font-weight:bold;">International Presence</span>&nbsp;&nbsp;|&nbsp;&nbsp;UAE&nbsp;&nbsp;|&nbsp;&nbsp;Singapore&nbsp;&nbsp;|&nbsp;&nbsp;Mauritius&nbsp;&nbsp;|&nbsp;&nbsp;Hong Kong</td></tr>
  <tr><td style="padding:18px 18px 15px;background:${B_WARM};">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
      <td width="33.33%" valign="top" style="padding:0 8px;font:10px/1.55 ${SANS};color:#445163;"><b style="color:${B_NAVY};">Gurgaon — Sector 15</b><br>745-P, Lower Ground Floor<br>Sector 15-B, Gurgaon – 122001</td>
      <td width="33.33%" valign="top" style="padding:0 8px;font:10px/1.55 ${SANS};color:#445163;"><b style="color:${B_NAVY};">Gurgaon — Digital Greens</b><br>18-08, Tower B, Emaar Digital Greens<br>Golf Course Extension Road<br>Gurgaon – 122102</td>
      <td width="33.33%" valign="top" style="padding:0 8px;font:10px/1.55 ${SANS};color:#445163;"><b style="color:${B_NAVY};">Key Contact</b><br>Gaurav Sharma, Partner<br>+91 88607 16777<br><a href="mailto:gaurav@tagadvisors.in" style="color:#445163;">gaurav@tagadvisors.in</a><br><a href="mailto:contact@taggroup.in" style="color:#445163;">contact@taggroup.in</a><br><a href="https://www.linkedin.com/in/gaurav-s-09373715/" style="color:#445163;">LinkedIn</a></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:13px 24px 18px;background:${B_WARM};border-top:1px solid #dedbd3;font:9px/1.5 ${SANS};color:#6b7280;">This update is prepared from publicly available information for general client knowledge and benefit. It does not constitute legal, tax, regulatory, investment or transaction advice. Facts and implications should be independently assessed against the circumstances of each matter before action is taken.${browser}${unsubscribe}</td></tr>
</table>
</td></tr></table>
</body></html>`
}
