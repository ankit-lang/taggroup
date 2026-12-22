import { createAdminClient } from '@/lib/supabase/admin'
import { buildUnsubscribeHeaders, isResendConfigured, sendEmail } from '@/lib/email'
import { BUNDLED_BRIEFINGS } from '@/data/briefings'
import { briefingEmailAttachments, renderBriefingEmail, siteUrl } from './email-template'
import { generateEdition } from './generate'
import { EDITIONS, briefingTitle, type Briefing, type EditionKey } from './schema'
import { briefingPath, nextRef, saveBriefing, todayIST } from './service'
import { embedInlineImages, listRecipients } from '@/lib/newsletter-lists'

/**
 * Automatic weekly editions (Tuesday Tax and Finance, Friday Capital & Growth, 12:00 IST).
 *
 * Settings (env):
 *   BRIEFING_MODE                 test (default) | live | off
 *                                 test: e-mails only BRIEFING_RECIPIENTS with a [TEST] subject; nothing is saved
 *                                       or published and no reference number is used up.
 *                                 live: saves + publishes on /insights/briefings, uses the next TAG/DB number,
 *                                       e-mails BRIEFING_RECIPIENTS (+ all subscribers if enabled).
 *   BRIEFING_RECIPIENTS           comma-separated addresses that always receive the issue
 *   BRIEFING_SEND_TO_SUBSCRIBERS  true → live issues also go to that edition's newsletter list (newsletter_subscribers)
 *   BRIEFING_REPORT_TO            who gets the "sent / failed" report (default: BRIEFING_RECIPIENTS)
 *   BRIEFING_LAST_REF             last issue sent outside the website, e.g. TAG/DB/2026/080
 */

export type RunMode = 'test' | 'live'
export type RunResult = {
  ok: boolean
  status: 'sent' | 'skipped' | 'empty' | 'failed'
  message: string
  edition?: EditionKey
  ref?: string
  stories?: number
  sent?: number
  /** dryRun only: the rendered e-mail */
  html?: string
}

const list = (v?: string) => (v || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)

export function briefingSettings() {
  const mode = (process.env.BRIEFING_MODE || 'test').toLowerCase()
  const recipients = list(process.env.BRIEFING_RECIPIENTS)
  return {
    mode: (mode === 'live' ? 'live' : mode === 'off' ? 'off' : 'test') as RunMode | 'off',
    recipients,
    toSubscribers: process.env.BRIEFING_SEND_TO_SUBSCRIBERS === 'true',
    reportTo: list(process.env.BRIEFING_REPORT_TO).length ? list(process.env.BRIEFING_REPORT_TO) : recipients,
    lastRef: process.env.BRIEFING_LAST_REF || 'TAG/DB/2026/080',
  }
}

/** Which edition runs on this IST date (Tue / Fri), or null. */
export function editionForDate(date: string): EditionKey | null {
  const [y, m, d] = date.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return (Object.values(EDITIONS).find(e => e.weekday === weekday)?.key as EditionKey) ?? null
}

function daysBefore(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d) - n * 86_400_000).toISOString().slice(0, 10)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

async function report(to: string[], subject: string, lines: string[]) {
  if (!to.length) return
  const html = `<div style="font:14px/1.6 Arial,sans-serif;color:#13243d;max-width:640px">${lines.map(l => (l.startsWith('<') ? l : `<p style="margin:0 0 8px">${esc(l)}</p>`)).join('')}</div>`
  await sendEmail({ to, subject, html }).catch(() => null)
}

function storyList(b: Briefing) {
  return `<ol style="padding-left:20px;margin:6px 0 14px">${b.items
    .map(
      it =>
        `<li style="margin-bottom:6px"><b>${esc(it.title)}</b> <span style="color:#6b7280">(${esc(it.section)} · ${esc(it.category)})</span><br>${
          it.source_url ? `<a href="${esc(it.source_url)}" style="color:#7b642f">${esc(it.source_label)}</a>` : `<span style="color:#6b7280">${esc(it.source_label)} — no verified link</span>`
        }</li>`
    )
    .join('')}</ol>`
}

/**
 * Generates and sends today's edition.
 * `force` overrides the edition (for a manual test on another weekday); `mode` overrides BRIEFING_MODE.
 */
export async function runScheduledEdition(opts: { edition?: EditionKey; mode?: RunMode; date?: string; dryRun?: boolean } = {}): Promise<RunResult> {
  const cfg = briefingSettings()
  const mode = opts.mode ?? cfg.mode
  if (mode === 'off') return { ok: true, status: 'skipped', message: 'BRIEFING_MODE=off.' }

  const date = opts.date ?? todayIST()
  const edition = opts.edition ?? editionForDate(date)
  if (!edition) return { ok: true, status: 'skipped', message: `${date} is not a Tuesday or Friday in India — nothing to send.` }
  const ed = EDITIONS[edition]

  if (!cfg.recipients.length && !(mode === 'live' && cfg.toSubscribers)) {
    return { ok: false, status: 'failed', message: 'BRIEFING_RECIPIENTS is empty — nobody to send to.' }
  }

  const supabase = createAdminClient()

  try {
    // 1. Never send the same day twice (live only).
    if (mode === 'live') {
      const { data: existing } = await supabase.from('briefings').select('sent_at, ref').eq('slug', date).maybeSingle()
      if (existing?.sent_at) return { ok: true, status: 'skipped', message: `${existing.ref} for ${date} was already sent.` }
    }

    // 2. Reference number + 15-day duplicate list.
    const ref = await nextRef(supabase, date, cfg.lastRef)
    const since = daysBefore(date, 15)
    const { data: recent } = await supabase.from('briefings').select('content').gte('briefing_date', since).lt('briefing_date', date)
    const exclude = [
      ...((recent || []) as { content: Briefing }[]).flatMap(r => r.content?.items?.map(i => i.title) || []),
      ...BUNDLED_BRIEFINGS.filter(b => b.briefing_date >= since && b.briefing_date < date).flatMap(b => b.content.items.map(i => i.title)),
    ]

    // 3. Research + write.
    const gen = await generateEdition(edition, { date, ref, exclude })
    const b = gen.briefing
    const testTag = mode === 'test' ? '[TEST] ' : ''

    if (!b.items.length) {
      await report(cfg.reportTo, `${testTag}${ed.subject}: no edition sent (${date})`, [
        `No eligible ${ed.masthead} stories were found for ${date}, so nothing was sent and ${ref} was not used.`,
      ])
      return { ok: true, status: 'empty', message: 'No eligible stories.', edition }
    }

    // Preview only: nothing saved, nothing e-mailed.
    if (opts.dryRun) {
      const html = renderBriefingEmail(b, { webUrl: '#', unsubscribeUrl: null, images: 'url', banner: `PREVIEW — ${gen.model} · ${b.items.length} stories · ${gen.removedLinks.length} dead links removed` })
      return { ok: true, status: 'skipped', message: 'Dry run — nothing sent.', edition, ref, stories: b.items.length, html }
    }

    // 4. Live: save + publish on the website.
    let webUrl = '#'
    let rowId: string | null = null
    if (mode === 'live') {
      const row = await saveBriefing(supabase, b, { status: 'published', source: 'ai' })
      rowId = row.id
      webUrl = `${siteUrl()}${briefingPath(row.slug)}`
    }

    // 5. Recipients: fixed list (+ subscribers in live mode), one e-mail each.
    const targets = new Map<string, string | null>(cfg.recipients.map(e => [e, null]))
    // Only this edition's own newsletter list (TAG Capital & Growth / TAG Tax & Finance).
    if (mode === 'live' && cfg.toSubscribers) {
      for (const [email, token] of await listRecipients(supabase, edition)) targets.set(email, token)
    }

    const subject = `${testTag}${briefingTitle(date, edition)}`
    const banner = mode === 'test' ? `TEST ISSUE — generated automatically by taggroup.in for review. Not sent to clients; reference ${ref} is a preview only.` : undefined
    const attachments = briefingEmailAttachments(b)
    let sent = 0
    const failed: string[] = []
    const queue = [...targets.entries()]
    const defaultConcurrency = isResendConfigured() ? 4 : 2
    const concurrency = Math.max(1, parseInt(process.env.EMAIL_CONCURRENCY || String(defaultConcurrency), 10) || defaultConcurrency)
    const defaultDelay = isResendConfigured() ? 0 : 250
    const delayMs = Math.max(0, parseInt(process.env.EMAIL_DELAY_MS || String(defaultDelay), 10) || defaultDelay)

    await Promise.all(
      Array.from({ length: Math.min(concurrency, Math.max(1, queue.length)) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [to, token] = next
          const unsubscribeUrl = token ? `${siteUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}` : null
          const res = await sendEmail({
            to,
            subject,
            html: renderBriefingEmail(b, { webUrl, unsubscribeUrl, images: 'url', banner }),
            fromName: ed.subject,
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

    if (rowId) {
      await supabase.from('briefings').update({ sent_at: new Date().toISOString(), sent_count: sent }).eq('id', rowId)
      // Newsletter archive (self-contained copy, images embedded).
      await supabase
        .from('newsletter_issues')
        .insert({
          newsletter: edition,
          title: briefingTitle(date, edition),
          html: embedInlineImages(renderBriefingEmail(b, { webUrl, unsubscribeUrl: null, images: 'cid' }), attachments),
          source: 'auto',
          issue_date: date,
          status: sent ? 'sent' : 'failed',
          sent_count: sent,
          failed_count: failed.length,
        })
        .then(({ error }) => error && console.error('newsletter_issues insert failed:', error.message))
    }

    // 6. Report.
    await report(cfg.reportTo, `${testTag}${ed.subject} ${ref}: sent to ${sent}${failed.length ? `, ${failed.length} failed` : ''}`, [
      `<p style="margin:0 0 8px"><b>${esc(subject)}</b> — ${mode === 'live' ? `published at <a href="${esc(webUrl)}">${esc(webUrl)}</a> and ` : ''}sent to ${sent} recipient(s).</p>`,
      ...(failed.length ? [`Failed: ${failed.join(', ')}`] : []),
      `<p style="margin:12px 0 0"><b>${b.items.length} stories</b> (written by ${esc(gen.model)} with Google Search):</p>`,
      storyList(b),
      ...(gen.removedLinks.length ? [`Links removed because they did not open (404 / unknown site): ${gen.removedLinks.length}`] : []),
      ...(gen.droppedOffScope.length ? [`Out-of-scope stories dropped: ${gen.droppedOffScope.join('; ')}`] : []),
    ])

    return { ok: failed.length === 0, status: 'sent', message: `Sent to ${sent}${failed.length ? `, ${failed.length} failed` : ''}.`, edition, ref, stories: b.items.length, sent }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('runScheduledEdition:', msg)
    if (opts.dryRun) return { ok: false, status: 'failed', message: msg, edition }
    await report(cfg.reportTo, `⚠ ${mode === 'test' ? '[TEST] ' : ''}${ed.subject} was NOT sent (${date})`, [
      `The automatic ${ed.masthead} edition for ${date} failed, so nothing went to subscribers.`,
      `Error: ${msg}`,
    ])
    return { ok: false, status: 'failed', message: msg, edition }
  }
}
