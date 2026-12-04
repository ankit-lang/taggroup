import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email'
import { briefingSettings } from '@/lib/briefing/auto'
import { siteUrl } from '@/lib/briefing/email-template'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Receives a TAG newsletter e-mail from the Gmail Apps Script forwarder and sends it out.
 *
 * Auth: header "X-Webhook-Secret: <NEWSLETTER_WEBHOOK_SECRET>".
 * Body: { message_id, from, to, subject, date, html_body, text_body, raw_mime }
 *
 * NEWSLETTER_FORWARD_MODE (separate from BRIEFING_MODE, so the Tue/Fri cron is unaffected):
 *   test (default) → only BRIEFING_RECIPIENTS, subject prefixed "[TEST]"; repeats allowed
 *   live           → BRIEFING_RECIPIENTS + every active subscriber; each subject/message is sent once only
 *   off            → accepted but nothing sent
 *
 * Replies 202 straight away and sends in the background (after()), because Apps Script gives up on a
 * request after ~60 s and would then retry — which must never mean a second copy to every subscriber.
 * Progress and results are written to Admin → Activity Log; failures are e-mailed to BRIEFING_REPORT_TO.
 */

const FORWARDER = 'gmail forwarder'
const ALLOWED_SUBJECTS = ['tag capital & growth', 'tag daily briefing', 'tag tax and finance']

type Payload = {
  message_id?: string
  from?: string
  subject?: string
  html_body?: string
  text_body?: string
  /** msg.getRawContent(): needed for inline (cid:) images */
  raw_mime?: string
}

function secretOk(given: string | null) {
  const expected = process.env.NEWSLETTER_WEBHOOK_SECRET
  if (!expected || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** "Fwd: Fw: TAG Daily Briefing — 04 Dec" → "TAG Daily Briefing — 04 Dec" */
const cleanSubject = (s: string) => s.replace(/^\s*((fwd?|fw)\s*:\s*)+/i, '').trim()

/** Drops Gmail's "---------- Forwarded message ---------" header block when the issue was forwarded. */
function cleanHtml(html: string) {
  return html.replace(/<div[^>]*class="gmail_attr"[^>]*>[\s\S]*?<\/div>\s*(<br\s*\/?>\s*)*/i, '')
}

type Inline = { filename: string; content: Buffer; contentType: string; cid: string }

/**
 * Inline images (<img src="cid:…">) live in the e-mail's MIME parts, not in getBody(), so the script also
 * sends getRawContent(). Pulls out every base64 part with a Content-ID that the HTML actually uses.
 * Base64 lines never start with "--", so splitting on boundary lines is safe; nested multipart
 * containers have no Content-ID and are skipped.
 */
function inlineImages(raw: string, html: string): Inline[] {
  const out: Inline[] = []
  for (const chunk of raw.split(/\r?\n--/)) {
    const m = chunk.match(/^[^\r\n]*\r?\n([\s\S]*?)\r?\n\r?\n([\s\S]*)$/)
    if (!m) continue
    const headers = m[1].replace(/\r?\n[ \t]+/g, ' ') // unfold continuation lines
    const header = (name: string) => headers.match(new RegExp(`^${name}:[ \\t]*(.+)$`, 'im'))?.[1].trim()
    const cid = header('content-id')?.replace(/^<|>$/g, '')
    if (!cid || !html.includes(`cid:${cid}`) || !/base64/i.test(header('content-transfer-encoding') || '')) continue
    const type = header('content-type') || 'application/octet-stream'
    out.push({
      cid,
      contentType: type.split(';')[0].trim(),
      filename: type.match(/name="?([^";]+)/i)?.[1] || header('content-disposition')?.match(/filename="?([^";]+)/i)?.[1] || cid,
      content: Buffer.from(m[2].replace(/\s+/g, ''), 'base64'),
    })
  }
  return out
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function withFooter(html: string, unsubscribeUrl: string | null) {
  if (!unsubscribeUrl) return html
  return `${html}<div style="font:12px/1.6 Arial,sans-serif;color:#6b7280;text-align:center;margin:24px 0 8px">You receive this because you subscribed to TAG Insights. <a href="${esc(unsubscribeUrl)}" style="color:#6b7280">Unsubscribe</a></div>`
}

export async function POST(request: Request) {
  if (!secretOk(request.headers.get('x-webhook-secret'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: Payload
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Body must be JSON' }, { status: 400 })
  }

  const subject = cleanSubject(String(body.subject || ''))
  const html = cleanHtml(String(body.html_body || ''))
  if (!subject || !html.trim()) return Response.json({ error: 'subject and html_body are required' }, { status: 400 })

  // Not a newsletter: acknowledge (200) so the script stops retrying, but send nothing.
  if (!ALLOWED_SUBJECTS.some(s => subject.toLowerCase().includes(s))) {
    return Response.json({ ok: true, status: 'ignored', message: 'Subject is not a TAG newsletter.' })
  }

  const cfg = briefingSettings()
  const raw = (process.env.NEWSLETTER_FORWARD_MODE || 'test').toLowerCase()
  const mode = raw === 'live' ? 'live' : raw === 'off' ? 'off' : 'test'
  if (mode === 'off') return Response.json({ ok: true, status: 'skipped', message: 'NEWSLETTER_FORWARD_MODE=off.' })

  const supabase = createAdminClient()
  const outSubject = `${mode === 'test' ? '[TEST] ' : ''}${subject}`

  // Live: never send the same issue twice (same Gmail message, or same subject forwarded again).
  if (mode === 'live') {
    const ids = [body.message_id, outSubject].filter(Boolean).map(v => `"${String(v).replace(/"/g, '')}"`).join(',')
    const { data: prior, error } = await supabase
      .from('activity_log')
      .select('action, created_at')
      .eq('entity_type', 'newsletters')
      .eq('actor_email', FORWARDER)
      .eq('details->>mode', 'live') // test sends never block the real one
      .or(`entity_id.in.(${ids}),entity_title.in.(${ids})`)
      .neq('action', 'send failed')
      .limit(1)
    if (error) return Response.json({ error: `Duplicate check failed: ${error.message}` }, { status: 500 })
    if (prior?.length) return Response.json({ ok: true, status: 'duplicate', message: `Already sent (${prior[0].action}, ${prior[0].created_at}).` })
  }

  // Recipients: fixed list (+ subscribers in live mode), one e-mail each so unsubscribe links are personal.
  const targets = new Map<string, string | null>(cfg.recipients.map(e => [e, null]))
  if (mode === 'live') {
    const { data: subs, error } = await supabase.from('subscribers').select('email, unsubscribe_token').eq('status', 'active')
    if (error) return Response.json({ error: `Could not load subscribers: ${error.message}` }, { status: 500 })
    for (const s of subs || []) {
      const email = String(s.email || '').trim().toLowerCase()
      if (email) targets.set(email, s.unsubscribe_token ?? null)
    }
  }
  if (!targets.size) return Response.json({ error: 'No recipients.' }, { status: 500 })

  // Claim the issue in the activity log before replying, so a retry is caught by the duplicate check.
  const { data: row, error: claimError } = await supabase
    .from('activity_log')
    .insert({
      actor_email: FORWARDER,
      action: `sending to ${targets.size}${mode === 'test' ? ' (test)' : ''}`,
      entity_type: 'newsletters',
      entity_id: body.message_id ?? null,
      entity_title: outSubject,
      details: { from: body.from ?? null, mode },
    })
    .select('id')
    .single()
  if (claimError) return Response.json({ error: `Activity log write failed: ${claimError.message}` }, { status: 500 })

  const attachments = body.raw_mime ? inlineImages(String(body.raw_mime), html) : []

  after(async () => {
    let sent = 0
    const failed: string[] = []
    const queue = [...targets.entries()]
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [to, token] = next
          const unsubscribeUrl = token ? `${siteUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}` : null
          const res = await sendEmail({
            to,
            subject: outSubject,
            html: withFooter(html, unsubscribeUrl),
            attachments,
            headers: unsubscribeUrl ? { 'List-Unsubscribe': `<${unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined,
          })
          if (res.success) sent++
          else failed.push(to)
        }
      })
    )

    const action = sent ? `sent to ${sent}${mode === 'test' ? ' (test)' : ''}${failed.length ? `, ${failed.length} failed` : ''}` : 'send failed'
    await supabase
      .from('activity_log')
      .update({ action, details: { from: body.from ?? null, mode, sent, failed } })
      .eq('id', row.id)
      .then(({ error }) => error && console.error('activity log update failed:', error.message))
    console.log(`newsletter/from-email: "${outSubject}" (${body.message_id}) ${action}`)

    if (failed.length && cfg.reportTo.length) {
      await sendEmail({
        to: cfg.reportTo,
        subject: `⚠ ${outSubject}: ${action}`,
        html: `<p style="font:14px/1.6 Arial,sans-serif">The Gmail forwarder sent <b>${esc(outSubject)}</b> to ${sent} of ${targets.size} recipient(s).</p><p style="font:14px/1.6 Arial,sans-serif">Failed: ${esc(failed.join(', '))}</p>`,
      }).catch(() => null)
    }
  })

  return Response.json({ ok: true, status: 'accepted', mode, recipients: targets.size }, { status: 202 })
}

export function GET() {
  return Response.json(
    { error: 'Use POST. If you POSTed and see this, a redirect (e.g. http → https) turned it into GET — use the https URL.' },
    { status: 405 }
  )
}
