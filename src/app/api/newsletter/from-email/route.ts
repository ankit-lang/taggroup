import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email'
import { briefingSettings } from '@/lib/briefing/auto'
import { NEWSLETTERS, newsletterForSubject } from '@/lib/newsletters'
import { embedInlineImages, listRecipients, sendToRecipients, todayIndia } from '@/lib/newsletter-lists'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Receives a TAG newsletter e-mail from the Gmail Apps Script forwarder and sends it to THAT newsletter's
 * subscriber list only:
 *   "TAG Capital & Growth …" → capital_growth list      "TAG Tax and Finance …" → tax_finance list
 * Anything else (incl. TAG Daily Briefing) is acknowledged and ignored.
 *
 * Auth: header "X-Webhook-Secret: <NEWSLETTER_WEBHOOK_SECRET>".
 * Body: { message_id, from, to, subject, date, html_body, text_body, raw_mime }
 *
 * NEWSLETTER_FORWARD_MODE (separate from BRIEFING_MODE, so the Tue/Fri cron is unaffected):
 *   test (default) → only BRIEFING_RECIPIENTS, subject prefixed "[TEST]"; repeats allowed; not archived
 *   live           → BRIEFING_RECIPIENTS + the list's active subscribers; archived in newsletter_issues,
 *                    which also guarantees each issue (Gmail message or subject) is sent once only
 *   off            → accepted but nothing sent
 *
 * Replies 202 straight away and sends in the background (after()), because Apps Script gives up on a
 * request after ~60 s and would then retry — which must never mean a second copy to every subscriber.
 */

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

/** Drops Gmail's "---------- Forwarded message ---------" header block and safe-redirect tracking attrs. */
function cleanHtml(html: string) {
  return html
    .replace(/<div[^>]*class="gmail_attr"[^>]*>[\s\S]*?<\/div>\s*(<br\s*\/?>\s*)*/i, '')
    .replace(/\s+data-saferedirecturl="[^"]*"/gi, '')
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

/**
 * Adds a personal unsubscribe button. The forwarded issue is usually a full document, and mail clients drop
 * anything after </html>, so the footer goes just before the last </body> (or at the end of a fragment).
 */
function withFooter(html: string, unsubscribeUrl: string | null, name: string) {
  if (!unsubscribeUrl) return html
  const footer = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:22px 16px 30px;font:12px/1.6 Arial,Helvetica,sans-serif;color:#6b7280;">You receive this because you subscribed to ${esc(name)}.<br><a href="${esc(unsubscribeUrl)}" target="_blank" style="display:inline-block;margin-top:10px;padding:9px 22px;border:1px solid #cbd5e1;border-radius:4px;font:600 12px Arial,Helvetica,sans-serif;color:#475569;text-decoration:none;">Unsubscribe</a></td></tr></table>`
  const i = html.toLowerCase().lastIndexOf('</body>')
  return i === -1 ? html + footer : html.slice(0, i) + footer + html.slice(i)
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

  // Not one of the two newsletters: acknowledge (200) so the script stops retrying, but send nothing.
  const list = newsletterForSubject(subject)
  if (!list) return Response.json({ ok: true, status: 'ignored', message: 'Subject is not TAG Capital & Growth or TAG Tax and Finance.' })

  const cfg = briefingSettings()
  const raw = (process.env.NEWSLETTER_FORWARD_MODE || 'test').toLowerCase()
  const mode = raw === 'live' ? 'live' : raw === 'off' ? 'off' : 'test'
  if (mode === 'off') return Response.json({ ok: true, status: 'skipped', message: 'NEWSLETTER_FORWARD_MODE=off.' })

  const supabase = createAdminClient()
  const outSubject = `${mode === 'test' ? '[TEST] ' : ''}${subject}`
  const attachments = body.raw_mime ? inlineImages(String(body.raw_mime), html) : []

  // Recipients: fixed list (+ this newsletter's subscribers in live mode), one e-mail each.
  const targets = new Map<string, string | null>(cfg.recipients.map(e => [e, null]))
  if (mode === 'live') {
    try {
      for (const [email, token] of await listRecipients(supabase, list)) targets.set(email, token)
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 })
    }
  }
  if (!targets.size) return Response.json({ error: 'No recipients.' }, { status: 500 })

  // Live: archive the issue BEFORE replying. The unique message_id / (list, subject) indexes make this the
  // duplicate guard: a retry or a second forward of the same issue fails here and nothing is re-sent.
  let issueId: string | null = null
  if (mode === 'live') {
    const { data: issue, error } = await supabase
      .from('newsletter_issues')
      .insert({
        newsletter: list,
        title: subject,
        html: embedInlineImages(html, attachments),
        source: 'gmail',
        message_id: body.message_id || null,
        issue_date: todayIndia(),
      })
      .select('id')
      .single()
    if (error?.code === '23505') return Response.json({ ok: true, status: 'duplicate', message: `"${subject}" was already sent.` })
    if (error) return Response.json({ error: `Could not archive the issue: ${error.message}` }, { status: 500 })
    issueId = issue.id
  }

  after(async () => {
    const { sent, failed } = await sendToRecipients({
      recipients: targets,
      subject: outSubject,
      html: unsubscribeUrl => withFooter(html, unsubscribeUrl, NEWSLETTERS[list].name),
      attachments,
      fromName: NEWSLETTERS[list].name,
    })
    const summary = `${sent} sent${failed.length ? `, ${failed.length} failed` : ''}`
    console.log(`newsletter/from-email: "${outSubject}" → ${list} (${body.message_id}): ${summary}`)

    if (issueId) {
      await supabase
        .from('newsletter_issues')
        .update({ status: sent ? 'sent' : 'failed', sent_count: sent, failed_count: failed.length })
        .eq('id', issueId)
        .then(({ error }) => error && console.error('newsletter_issues update failed:', error.message))
    } else {
      // Test sends aren't archived; still show them in Admin → Activity Log.
      await supabase
        .from('activity_log')
        .insert({ actor_email: 'gmail forwarder', action: `test: ${summary}`, entity_type: 'newsletter_issues', entity_id: body.message_id ?? null, entity_title: outSubject, details: { newsletter: list, mode, sent, failed } })
        .then(({ error }) => error && console.error('activity log write failed:', error.message))
    }

    if (failed.length && cfg.reportTo.length) {
      await sendEmail({
        to: cfg.reportTo,
        subject: `⚠ ${outSubject}: ${summary}`,
        html: `<p style="font:14px/1.6 Arial,sans-serif">The Gmail forwarder sent <b>${esc(outSubject)}</b> to ${sent} of ${targets.size} ${esc(NEWSLETTERS[list].name)} recipient(s).</p><p style="font:14px/1.6 Arial,sans-serif">Failed: ${esc(failed.join(', '))}</p>`,
      }).catch(() => null)
    }
  })

  return Response.json({ ok: true, status: 'accepted', mode, newsletter: list, recipients: targets.size }, { status: 202 })
}

export function GET() {
  return Response.json(
    { error: 'Use POST. If you POSTed and see this, a redirect (e.g. http → https) turned it into GET — use the https URL.' },
    { status: 405 }
  )
}
