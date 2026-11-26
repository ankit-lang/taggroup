import { siteUrl } from '@/lib/briefing/email-template'

const NAVY = '#1a2332'
const GOLD = '#c9a84c'
const MUTED = '#6b7280'
const RULE = '#e5e7eb'
const FONT = "Georgia, 'Times New Roman', serif"
const SANS = 'Arial, Helvetica, sans-serif'

function esc(s: string | null | undefined) {
  return (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export function newsletterUnsubscribeUrl(token: string) {
  return `${siteUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`
}

/**
 * Branded, table-based newsletter e-mail (inline styles so it survives Gmail / Outlook).
 * `contentHtml` is the admin's rich-text body. `unsubscribeUrl` is per recipient (null = preview).
 */
export function renderNewsletterEmail(opts: {
  subject: string
  contentHtml: string
  imageUrl?: string | null
  unsubscribeUrl: string | null
  recipient?: string | null
}) {
  const site = siteUrl()
  const unsubscribe = opts.unsubscribeUrl
    ? `
    <tr><td align="center" style="padding:4px 32px 8px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="border:1px solid #cbd5e1;border-radius:4px;">
          <a href="${esc(opts.unsubscribeUrl)}" target="_blank"
             style="display:inline-block;padding:9px 22px;font:600 12px ${SANS};letter-spacing:0.5px;color:#475569;text-decoration:none;">
            Unsubscribe
          </a>
        </td>
      </tr></table>
    </td></tr>`
    : ''

  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(opts.subject)}</title>
<style>
  .nl-body img { max-width: 100% !important; height: auto !important; }
  .nl-body a { color: ${NAVY}; }
  @media (max-width: 620px) { .nl-pad { padding-left: 20px !important; padding-right: 20px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(opts.subject)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#ffffff;">

  <tr><td class="nl-pad" style="background:${NAVY};padding:24px 32px;">
    <div style="font:700 13px ${SANS};letter-spacing:3px;color:${GOLD};">TAG ADVISORS</div>
    <div style="margin-top:6px;font:700 24px/1.25 ${FONT};color:#ffffff;">${esc(opts.subject)}</div>
  </td></tr>

  ${opts.imageUrl ? `<tr><td style="padding:0;"><img src="${esc(opts.imageUrl)}" alt="" width="640" style="display:block;width:100%;max-width:640px;height:auto;border:0;"></td></tr>` : ''}

  <tr><td class="nl-pad nl-body" style="padding:28px 32px;font:16px/1.65 ${SANS};color:#1f2937;">
    ${opts.contentHtml}
  </td></tr>

  <tr><td class="nl-pad" style="padding:0 32px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="border-top:2px solid ${GOLD};padding-top:16px;font:13px/1.6 ${SANS};color:${MUTED};">
        <strong style="color:${NAVY};">TAG Advisors</strong> &nbsp;·&nbsp; Tax, Cross-Border &amp; CFO Advisory<br>
        18-08, Tower B, Emaar Digital Greens, Golf Course Extension Road, Gurugram – 122102<br>
        <a href="mailto:contact@taggroup.in" style="color:${NAVY};">contact@taggroup.in</a> &nbsp;·&nbsp;
        <a href="${site}" style="color:${NAVY};">taggroup.in</a>
      </td>
    </tr></table>
  </td></tr>

  <tr><td class="nl-pad" style="background:#f9fafb;border-top:1px solid ${RULE};padding:20px 32px 6px;font:12px/1.6 ${SANS};color:#9ca3af;text-align:center;">
    You are receiving this e-mail${opts.recipient ? ` at <span style="color:${MUTED};">${esc(opts.recipient)}</span>` : ''} because you subscribed to TAG Insights.<br>
    This newsletter is for general information only and does not constitute professional advice.
  </td></tr>
  ${unsubscribe ? unsubscribe.replace('<tr><td align="center" style="padding:4px 32px 8px;">', '<tr><td align="center" style="background:#f9fafb;padding:8px 32px 22px;">') : ''}

</table>
</td></tr></table>
</body></html>`
}
