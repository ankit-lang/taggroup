import nodemailer, { type Transporter } from 'nodemailer'

export const isResendConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim())
export const isEmailConfigured = () =>
  isResendConfigured() || Boolean(process.env.EMAIL_USER?.trim() || process.env.SMTP_USER?.trim())
export const replyToEmail = () => (process.env.REPLY_TO_EMAIL || 'contact@taggroup.in').trim()

/**
 * RFC 2369 / RFC 8058 unsubscribe headers.
 * Includes one-click POST header only when an https:// URL is provided (RFC 8058 requirement).
 * Fixed/test recipients without a token still receive a valid mailto: List-Unsubscribe header.
 */
export function buildUnsubscribeHeaders(unsubscribeUrl: string | null): Record<string, string> {
  const mailto = `<mailto:${replyToEmail()}?subject=Unsubscribe>`
  if (!unsubscribeUrl) return { 'List-Unsubscribe': mailto }
  const headers: Record<string, string> = { 'List-Unsubscribe': `<${unsubscribeUrl}>, ${mailto}` }
  if (/^https:\/\//i.test(unsubscribeUrl)) {
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'
  }
  return headers
}

let smtpTransporter: Transporter | null = null
function getTransporter() {
  if (!smtpTransporter) {
    const port = parseInt(process.env.EMAIL_PORT || process.env.SMTP_PORT || '465', 10)
    smtpTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465 || process.env.SMTP_SECURE === 'true', // true for 465, false for other ports like 587
      pool: true,
      maxConnections: 2,
      maxMessages: 50,
      rateDelta: 1000,
      rateLimit: 2,
      auth: {
        user: process.env.EMAIL_USER || process.env.SMTP_USER,
        pass: process.env.EMAIL_PASS || process.env.SMTP_PASS,
      },
    })
  }
  return smtpTransporter
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rarr: '→',
  larr: '←',
  mdash: '—',
  ndash: '–',
  middot: '·',
  bull: '•',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
}

export function htmlToText(html: string) {
  return html
    .replace(/<(style|script|head|title)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|table)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    })
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

type EmailAttachment = { filename: string; content: Buffer; contentType: string; cid?: string }

async function sendViaResend(opts: {
  from: string
  to: string[]
  bcc?: string[]
  replyTo: string
  subject: string
  html: string
  text: string
  headers?: Record<string, string>
  attachments?: EmailAttachment[]
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const payload: Record<string, unknown> = {
    from: opts.from,
    to: opts.to,
    reply_to: opts.replyTo,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
  }
  if (opts.bcc?.length) payload.bcc = opts.bcc
  if (opts.headers && Object.keys(opts.headers).length) payload.headers = opts.headers
  if (opts.attachments?.length) {
    payload.attachments = opts.attachments.map(a => ({
      filename: a.filename,
      content: a.content.toString('base64'),
      content_type: a.contentType,
      ...(a.cid ? { content_id: a.cid } : {}),
    }))
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(`Resend API ${res.status}: ${data?.message || data?.name || res.statusText}`)
  }
  return data
}

export async function sendEmail({
  to,
  subject,
  html,
  bcc,
  headers,
  attachments,
  fromName,
  replyTo,
}: {
  to: string | string[]
  subject: string
  html: string
  bcc?: string[]
  headers?: Record<string, string>
  /** e.g. inline images: { filename, content: Buffer, contentType, cid } referenced as <img src="cid:…"> */
  attachments?: EmailAttachment[]
  /** Optional display name override (defaults to EMAIL_FROM_NAME or "TAG Advisors"). */
  fromName?: string
  /** Optional Reply-To override (defaults to REPLY_TO_EMAIL or "contact@taggroup.in"). */
  replyTo?: string
}) {
  try {
    // Some strict SMTP servers reject emails with 'bare CR' (\r without \n)
    const safeHtml = html.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    const safeSubject = subject.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    const safeText = htmlToText(safeHtml)
    const fromEmail = (
      process.env.EMAIL_FROM ||
      process.env.FROM_EMAIL ||
      process.env.EMAIL_USER ||
      process.env.SMTP_USER ||
      ''
    ).trim()
    if (!fromEmail) throw new Error('Neither EMAIL_FROM nor EMAIL_USER is configured.')
    const displayName = (fromName || process.env.EMAIL_FROM_NAME || 'TAG Advisors').replace(/[\r\n"]/g, '').trim() || 'TAG Advisors'
    const from = `"${displayName}" <${fromEmail}>`
    const finalReplyTo = (replyTo || replyToEmail()).trim()

    if (isResendConfigured()) {
      const info = await sendViaResend({
        from,
        to: Array.isArray(to) ? to : [to],
        bcc,
        replyTo: finalReplyTo,
        subject: safeSubject,
        html: safeHtml,
        text: safeText,
        headers,
        attachments,
      })
      return { success: true, info }
    }

    const info = await getTransporter().sendMail({
      from,
      to: Array.isArray(to) ? to.join(', ') : to,
      subject: safeSubject,
      html: safeHtml,
      // Plain-text alternative: HTML-only mail scores worse with spam filters.
      text: safeText,
      replyTo: finalReplyTo,
      ...(bcc?.length ? { bcc: bcc.join(', ') } : {}),
      ...(headers ? { headers } : {}),
      ...(attachments?.length
        ? { attachments: attachments.map(a => ({ ...a, ...(a.cid ? { contentDisposition: 'inline' as const } : {}) })) }
        : {}),
    })
    return { success: true, info }
  } catch (error) {
    console.error('Error sending email:', error)
    return { success: false, error }
  }
}
