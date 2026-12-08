import { requireAdmin } from '@/lib/auth/admin'
import { htmlToText } from '@/lib/email'
import { NEWSLETTERS, NEWSLETTER_KEYS, isNewsletterKey } from '@/lib/newsletters'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Downloads archived newsletter issues as ONE file (Super Admins only).
 *
 *   GET /api/admin/newsletter-archive?newsletter=all|capital_growth|tax_finance
 *       &from=YYYY-MM-DD&to=YYYY-MM-DD
 *       &format=html   one .html file (opens anywhere, keeps the layout)
 *              print  same page shown in the browser with the print dialog → "Save as PDF"
 *              txt    plain text, the lightest
 *       &images=0      leave images out (much smaller file)
 *
 * Streams issue by issue so a year of issues doesn't have to sit in memory.
 */

const PAGE = 15
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)
const fmtDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })

type Issue = { id: string; newsletter: string; title: string; issue_date: string; html: string }

/** An archived e-mail is a full document or a fragment; keep only what goes inside <body>. */
function bodyOf(html: string, images: boolean) {
  let out = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html
  out = out.replace(/<(script|title|meta|link)\b[\s\S]*?(<\/\1>|\/?>)/gi, '').replace(/<\/?(html|head|body)\b[^>]*>/gi, '')
  if (!images) out = out.replace(/<img\b[^>]*>/gi, '')
  return out
}

export async function GET(request: Request) {
  const admin = await requireAdmin('super_admin')
  if ('error' in admin) return new Response(admin.error, { status: 401 })

  const p = new URL(request.url).searchParams
  const which = p.get('newsletter') || 'all'
  const lists = which === 'all' ? NEWSLETTER_KEYS : isNewsletterKey(which) ? [which] : null
  const from = p.get('from')
  const to = p.get('to')
  const format = p.get('format') === 'txt' ? 'txt' : p.get('format') === 'print' ? 'print' : 'html'
  const images = p.get('images') !== '0'
  if (!lists || !isDate(from) || !isDate(to) || from > to) return new Response('Bad newsletter or date range.', { status: 400 })

  const db = admin.supabase
  const { count, error } = await db
    .from('newsletter_issues')
    .select('id', { count: 'exact', head: true })
    .in('newsletter', lists)
    .gte('issue_date', from)
    .lte('issue_date', to)
    .neq('status', 'failed')
  if (error) return new Response(error.message, { status: 500 })

  const label = lists.length === 1 ? NEWSLETTERS[lists[0]].name : 'TAG Newsletters'
  const range = `${fmtDate(from)} – ${fmtDate(to)}`
  const fileBase = `${lists.length === 1 ? lists[0].replace('_', '-') : 'tag-newsletters'}_${from}_to_${to}`
  const enc = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      const write = (s: string) => controller.enqueue(enc.encode(s))
      try {
        // Header + table of contents (titles only, cheap query).
        const { data: toc } = await db
          .from('newsletter_issues')
          .select('id, newsletter, title, issue_date')
          .in('newsletter', lists)
          .gte('issue_date', from)
          .lte('issue_date', to)
          .neq('status', 'failed')
          .order('issue_date')
          .order('created_at')
        const name = (k: string) => (isNewsletterKey(k) ? NEWSLETTERS[k].name : k)

        if (format === 'txt') {
          write(`${label}\n${range} · ${count ?? 0} issue(s)\n\n`)
        } else {
          write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(label)} · ${esc(range)}</title>
<style>
  body{margin:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#13243d}
  .cover,.issue{max-width:760px;margin:24px auto;background:#fff;padding:28px 32px;box-shadow:0 2px 10px rgba(0,0,0,.06)}
  .cover h1{font:700 28px Georgia,serif;margin:0 0 6px}.cover p{color:#6b7280;margin:0 0 18px}
  .cover ol{padding-left:20px;line-height:1.8}.cover a{color:#7b642f;text-decoration:none}
  .meta{font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#7b642f;border-bottom:2px solid #c9a84c;padding-bottom:8px;margin-bottom:18px}
  .issue img{max-width:100%;height:auto}.issue table{max-width:100%}
  .printbar{position:sticky;top:0;background:#1a2332;color:#fff;padding:10px 16px;text-align:center;font-size:14px}
  .printbar button{margin-left:10px;padding:6px 14px;border:0;border-radius:4px;background:#c9a84c;color:#1a2332;font-weight:700;cursor:pointer}
  @media print{body{background:#fff}.printbar{display:none}.cover,.issue{box-shadow:none;margin:0 auto;max-width:none;padding:0}.issue{break-before:page}}
</style></head><body>
${format === 'print' ? `<div class="printbar">Choose “Save as PDF” in the print dialog.<button onclick="window.print()">Print / Save as PDF</button></div>` : ''}
<section class="cover"><h1>${esc(label)}</h1><p>${esc(range)} · ${count ?? 0} issue(s)</p><ol>${(toc || [])
            .map(i => `<li><a href="#i-${i.id}">${esc(fmtDate(i.issue_date))} — ${esc(i.title)}</a>${lists.length > 1 ? ` <small>(${esc(name(i.newsletter))})</small>` : ''}</li>`)
            .join('')}</ol></section>\n`)
        }

        // Issues, a page at a time.
        for (let offset = 0; offset < (count ?? 0); offset += PAGE) {
          const { data, error: pageError } = await db
            .from('newsletter_issues')
            .select('id, newsletter, title, issue_date, html')
            .in('newsletter', lists)
            .gte('issue_date', from)
            .lte('issue_date', to)
            .neq('status', 'failed')
            .order('issue_date')
            .order('created_at')
            .range(offset, offset + PAGE - 1)
          if (pageError) throw new Error(pageError.message)
          for (const i of (data || []) as Issue[]) {
            if (format === 'txt') {
              write(`${'='.repeat(72)}\n${name(i.newsletter)} · ${fmtDate(i.issue_date)}\n${i.title}\n${'='.repeat(72)}\n\n${htmlToText(bodyOf(i.html, false))}\n\n`)
            } else {
              write(`<section class="issue" id="i-${i.id}"><div class="meta">${esc(name(i.newsletter))} · ${esc(fmtDate(i.issue_date))}</div>${bodyOf(i.html, images)}</section>\n`)
            }
          }
        }
        if (format !== 'txt') write(format === 'print' ? `<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),400))</script></body></html>` : '</body></html>')
      } catch (e) {
        write(`\n\nExport stopped: ${e instanceof Error ? e.message : String(e)}\n`)
      }
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': format === 'txt' ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      ...(format === 'print' ? {} : { 'content-disposition': `attachment; filename="${fileBase}.${format === 'txt' ? 'txt' : 'html'}"` }),
    },
  })
}
