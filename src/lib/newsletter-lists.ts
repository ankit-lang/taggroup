import type { SupabaseClient } from '@supabase/supabase-js'
import { buildUnsubscribeHeaders, isResendConfigured, sendEmail } from '@/lib/email'
import { siteUrl } from '@/lib/briefing/email-template'
import { FRIDAY_HEADER_JPG, NEWSLETTER_LOGO_PNG, TUESDAY_HEADER_JPG } from '@/lib/briefing/edition-assets'
import { NEWSLETTER_KEYS, type NewsletterKey } from '@/lib/newsletters'

/**
 * Server-side helpers for the two independent newsletter lists (see lib/newsletters.ts and
 * supabase/migrations/11_newsletter_lists.sql). Sending code passes the service-role client;
 * admin pages pass the signed-in client (RLS: Super Admins only).
 */

export type Attachment = { filename: string; content: Buffer; contentType: string; cid?: string }

export const unsubscribeUrlFor = (token: string) => `${siteUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`

/**
 * Active subscribers of one or more lists → e-mail → unsubscribe token.
 * With several lists a person on both gets ONE e-mail (their first list's token).
 */
export async function listRecipients(supabase: SupabaseClient, lists: NewsletterKey | NewsletterKey[]) {
  const keys = Array.isArray(lists) ? lists : [lists]
  const { data, error } = await supabase
    .from('newsletter_subscribers')
    .select('email, unsubscribe_token, newsletter')
    .in('newsletter', keys)
    .eq('status', 'active')
    .order('created_at')
  if (error) throw new Error(`Could not load subscribers: ${error.message}`)
  const out = new Map<string, string>()
  for (const r of data || []) if (!out.has(r.email)) out.set(r.email, r.unsubscribe_token)
  return out
}

/** Adds (or re-activates) one e-mail on the given lists. Never touches the person's other lists. */
export async function subscribe(
  supabase: SupabaseClient,
  lists: NewsletterKey[],
  input: { email: string; name?: string | null; company?: string | null; designation?: string | null; source: string }
) {
  const email = input.email.trim().toLowerCase()
  const keys = [...new Set(lists)].filter(k => NEWSLETTER_KEYS.includes(k))
  if (!keys.length) return { error: 'Choose at least one newsletter.' }
  const extra = Object.fromEntries(
    (['name', 'company', 'designation'] as const).filter(f => input[f]?.trim()).map(f => [f, input[f]!.trim().slice(0, 200)])
  )
  const { error } = await supabase
    .from('newsletter_subscribers')
    .upsert(keys.map(newsletter => ({ newsletter, email, status: 'active', source: input.source, ...extra })), { onConflict: 'newsletter,email' })
  return { error: error?.message ?? null }
}

/**
 * Sends one e-mail per recipient (rate-limited for SMTP), each with its own
 * unsubscribe link + RFC 8058 one-click headers. `html` gets that recipient's link (null = none).
 */
export async function sendToRecipients(opts: {
  recipients: Map<string, string | null>
  subject: string
  html: (unsubscribeUrl: string | null) => string
  attachments?: Attachment[]
  fromName?: string
}) {
  let sent = 0
  const failed: string[] = []
  const queue = [...opts.recipients.entries()]
  const defaultConcurrency = isResendConfigured() ? 4 : 2
  const concurrency = Math.max(1, parseInt(process.env.EMAIL_CONCURRENCY || String(defaultConcurrency), 10) || defaultConcurrency)
  const defaultDelay = isResendConfigured() ? 0 : 250
  const delayMs = Math.max(0, parseInt(process.env.EMAIL_DELAY_MS || String(defaultDelay), 10) || defaultDelay)

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [to, token] = next
        const unsubscribeUrl = token ? unsubscribeUrlFor(token) : null
        const res = await sendEmail({
          to,
          subject: opts.subject,
          html: opts.html(unsubscribeUrl),
          attachments: opts.attachments,
          fromName: opts.fromName,
          headers: buildUnsubscribeHeaders(unsubscribeUrl),
        })
        if (res.success) sent++
        else failed.push(to)
        if (delayMs > 0 && queue.length > 0) {
          await new Promise(resolve => setTimeout(resolve, delayMs))
        }
      }
    })
  )
  return { sent, failed }
}

/** Replaces <img src="cid:…"> with data: URIs so an archived issue still shows its images on its own. */
export function embedInlineImages(html: string, attachments: Attachment[]) {
  let out = html
  for (const a of attachments) {
    if (!a.cid) continue
    out = out.split(`cid:${a.cid}`).join(`data:${a.contentType};base64,${a.content.toString('base64')}`)
  }
  return out
}

const KNOWN_ASSET_URLS: [string, string][] = [
  [NEWSLETTER_LOGO_PNG, 'tag-signature-logo.png'],
  [TUESDAY_HEADER_JPG, 'tuesday-header.jpg'],
  [FRIDAY_HEADER_JPG, 'friday-header.jpg'],
]

/**
 * Inverse of embedInlineImages for emailing an archived issue.
 * Gmail/Outlook strip `data:` image URIs, so known TAG artwork becomes HTTPS URLs
 * and any other embedded base64 images are restored as inline `cid:` attachments.
 */
export function prepareArchivedHtmlForEmail(html: string): { html: string; attachments: Attachment[] } {
  const base = siteUrl()
  const known = new Map(KNOWN_ASSET_URLS.map(([b64, file]) => [b64, `${base}/assets/newsletter/${file}`]))
  const attachments: Attachment[] = []
  const cidByData = new Map<string, string>()

  const out = html.replace(/data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([A-Za-z0-9+/=]+)/gi, (_full, mime: string, b64: string) => {
    const hosted = known.get(b64)
    if (hosted) return hosted
    let cid = cidByData.get(b64)
    if (!cid) {
      cid = `archived-img-${attachments.length + 1}`
      const contentType = mime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mime.toLowerCase()
      const ext = contentType.split('/')[1] || 'png'
      attachments.push({ filename: `${cid}.${ext}`, content: Buffer.from(b64, 'base64'), contentType, cid })
      cidByData.set(b64, cid)
    }
    return `cid:${cid}`
  })

  return { html: out, attachments }
}

/** Today's date in India (YYYY-MM-DD). */
export const todayIndia = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10)
