import type { SupabaseClient } from '@supabase/supabase-js'
import { buildUnsubscribeHeaders, isResendConfigured, sendEmail } from '@/lib/email'
import { renderBriefingEmail, siteUrl } from './email-template'
import { Briefing, BriefingRow, BriefingSchema, BriefingStatus, EDITIONS, briefingTitle } from './schema'
import { NEWSLETTER_KEYS } from '@/lib/newsletters'
import { listRecipients } from '@/lib/newsletter-lists'
import { createAdminClient } from '@/lib/supabase/admin'

/** Public URL path of a briefing. */
export function briefingPath(slug: string) {
  return `/insights/briefings/${slug}`
}

/** Today's date in India (YYYY-MM-DD), regardless of server timezone. */
export function todayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

/** Next sequential reference, e.g. TAG/DB/2026/063 after TAG/DB/2026/062. */
export async function nextRef(supabase: SupabaseClient, date: string, floor?: string | null) {
  const year = date.slice(0, 4)
  const prefix = `TAG/DB/${year}/`
  const { data } = await supabase
    .from('briefings')
    .select('ref')
    .like('ref', `${prefix}%`)
    .order('ref', { ascending: false })
    .limit(1)
  let last = data?.[0]?.ref ? parseInt(String(data[0].ref).slice(prefix.length), 10) : 0
  if (!Number.isFinite(last)) last = 0
  // Issues sent outside the website (e.g. the client's old ChatGPT task) aren't in the DB: never go below that number.
  if (floor?.startsWith(prefix)) last = Math.max(last, parseInt(floor.slice(prefix.length), 10) || 0)
  return `${prefix}${String((Number.isFinite(last) ? last : 0) + 1).padStart(3, '0')}`
}

/** Inserts or replaces the briefing for its date (slug = date). */
export async function saveBriefing(
  supabase: SupabaseClient,
  briefing: Briefing,
  opts: { status: BriefingStatus; source: 'ai' | 'manual' }
): Promise<BriefingRow> {
  const content = BriefingSchema.parse(briefing)
  const { data, error } = await supabase
    .from('briefings')
    .upsert(
      {
        slug: content.date,
        ref: content.ref,
        briefing_date: content.date,
        title: briefingTitle(content.date, content.edition),
        content,
        status: opts.status,
        source: opts.source,
      },
      { onConflict: 'slug' }
    )
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data as BriefingRow
}

/**
 * E-mails a briefing to its newsletter list's active subscribers, one message per recipient
 * (so addresses are never exposed to each other and each gets their own
 * unsubscribe link). Refuses to send the same briefing twice unless `force`.
 */
export async function sendBriefing(supabase: SupabaseClient, row: BriefingRow, opts: { force?: boolean } = {}) {
  if (row.sent_at && !opts.force) {
    return { sent: 0, failed: 0, skipped: true as const }
  }

  // A weekly edition goes to its own newsletter list; a legacy daily briefing to anyone on either list (once).
  // Service key: the lists are Super-Admin-only under RLS, and the caller has already checked the user's role.
  const lists = row.content.edition ? [row.content.edition] : NEWSLETTER_KEYS
  const subscribers = [...(await listRecipients(createAdminClient(), lists)).entries()].map(([email, unsubscribe_token]) => ({ email, unsubscribe_token }))
  if (!subscribers.length) return { sent: 0, failed: 0, skipped: false as const }

  const base = siteUrl()
  const webUrl = `${base}${briefingPath(row.slug)}`
  let sent = 0
  let failed = 0

  // Small concurrency so SMTP providers don't throttle us.
  const queue = [...subscribers]
  const fromName = row.content.edition ? EDITIONS[row.content.edition].subject : undefined
  const defaultConcurrency = isResendConfigured() ? 4 : 2
  const concurrency = Math.max(1, parseInt(process.env.EMAIL_CONCURRENCY || String(defaultConcurrency), 10) || defaultConcurrency)
  const defaultDelay = isResendConfigured() ? 0 : 250
  const delayMs = Math.max(0, parseInt(process.env.EMAIL_DELAY_MS || String(defaultDelay), 10) || defaultDelay)

  const worker = async () => {
    for (let sub = queue.shift(); sub; sub = queue.shift()) {
      const unsubscribeUrl = sub.unsubscribe_token
        ? `${base}/api/newsletter/unsubscribe?token=${encodeURIComponent(sub.unsubscribe_token)}`
        : null
      const res = await sendEmail({
        to: sub.email,
        subject: row.title,
        html: renderBriefingEmail(row.content, { webUrl, unsubscribeUrl, images: 'url' }),
        fromName,
        headers: buildUnsubscribeHeaders(unsubscribeUrl),
      })
      if (res.success) sent++
      else failed++
      if (delayMs > 0 && queue.length > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs))
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, worker))

  await supabase
    .from('briefings')
    .update({ sent_at: new Date().toISOString(), sent_count: sent })
    .eq('id', row.id)

  return { sent, failed, skipped: false as const }
}
