import { createAdminClient } from '@/lib/supabase/admin'
import { NEWSLETTERS, isNewsletterKey } from '@/lib/newsletters'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `list` is the newsletter name for a per-list link; null for an old (pre-December 2026) link, which covers every list. */
type Sub = { email: string; status: string; list: string | null }

/**
 * Links from now on carry a per-list token (newsletter_subscribers) and only affect that one newsletter.
 * Links in e-mails sent before the two lists existed carry the old subscribers token: those affect the
 * person on every list, which is what they signed up to.
 */
async function findByToken(token: string | null): Promise<Sub | null> {
  if (!token || !UUID.test(token)) return null
  const db = createAdminClient()
  const { data: row } = await db.from('newsletter_subscribers').select('email, status, newsletter').eq('unsubscribe_token', token).maybeSingle()
  if (row) return { email: row.email, status: row.status, list: isNewsletterKey(row.newsletter) ? NEWSLETTERS[row.newsletter].name : row.newsletter }
  const { data: legacy } = await db.from('subscribers').select('email').eq('unsubscribe_token', token).maybeSingle()
  if (!legacy) return null
  const email = String(legacy.email).trim().toLowerCase()
  const { data: rows } = await db.from('newsletter_subscribers').select('status').eq('email', email)
  return { email, status: rows?.some(r => r.status === 'active') ? 'active' : 'unsubscribed', list: null }
}

async function setStatus(token: string, status: 'active' | 'unsubscribed') {
  const db = createAdminClient()
  const { data, error } = await db.from('newsletter_subscribers').update({ status }).eq('unsubscribe_token', token).select('id')
  if (!error && data?.length) return true
  const { data: legacy } = await db.from('subscribers').update({ status }).eq('unsubscribe_token', token).select('email')
  if (!legacy?.length) return false
  const email = String(legacy[0].email).trim().toLowerCase()
  const { error: e2 } = await db.from('newsletter_subscribers').update({ status }).eq('email', email)
  return !e2
}

/** "TAG Capital & Growth" / "TAG Capital & Growth and TAG Tax & Finance" */
const listName = (sub: Sub) => sub.list ?? Object.values(NEWSLETTERS).map(n => n.name).join(' and ')

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Masks an address for display: rankit2883@gmail.com → ra•••••••@gmail.com */
function mask(email: string) {
  const [user, domain] = email.split('@')
  return `${user.slice(0, 2)}${'•'.repeat(Math.max(3, user.length - 2))}@${domain}`
}

function page(opts: { title: string; body: string; status?: number }) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(opts.title)} — TAG Advisors</title>
<style>
  body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f3f4f6;color:#1f2937}
  .card{max-width:520px;margin:12vh auto;background:#fff;border-top:4px solid #c9a84c;box-shadow:0 10px 30px rgba(26,35,50,.08)}
  .head{background:#1a2332;padding:22px 32px;color:#c9a84c;font:700 13px Arial,sans-serif;letter-spacing:3px}
  .inner{padding:30px 32px 34px}
  h1{margin:0 0 12px;font:700 24px/1.3 Georgia,'Times New Roman',serif;color:#1a2332}
  p{line-height:1.65;margin:0 0 14px;color:#4b5563}
  .btn{display:inline-block;border:0;border-radius:4px;padding:12px 26px;font:600 14px Arial,sans-serif;cursor:pointer;text-decoration:none}
  .primary{background:#1a2332;color:#fff}.primary:hover{background:#2b3a52}
  .ghost{background:#fff;color:#1a2332;border:1px solid #cbd5e1}.ghost:hover{background:#f8fafc}
  .row{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
  .small{font-size:13px;color:#6b7280;margin-top:22px}
  a{color:#1a2332}
  @media(max-width:560px){.card{margin:0;min-height:100vh}.inner,.head{padding-left:20px;padding-right:20px}}
</style></head>
<body><div class="card"><div class="head">TAG ADVISORS</div><div class="inner">${opts.body}</div></div></body></html>`,
    { status: opts.status ?? 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
  )
}

const invalid = () =>
  page({
    title: 'Link not valid',
    status: 400,
    body: `<h1>This link is not valid</h1>
<p>The unsubscribe link is incomplete or has expired. To stop receiving e-mails, reply to any newsletter or write to <a href="mailto:contact@taggroup.in?subject=Unsubscribe">contact@taggroup.in</a> and we will remove you.</p>
<div class="row"><a class="btn ghost" href="/">Go to taggroup.in</a></div>`,
  })

function form(token: string, action: 'unsubscribe' | 'resubscribe', label: string, cls: string) {
  return `<form method="post" action="/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}" style="margin:0">
<input type="hidden" name="action" value="${action}"><button class="btn ${cls}" type="submit">${label}</button></form>`
}

// Link clicked in the e-mail → confirmation page (no change yet, so e-mail
// security scanners that pre-open links can't unsubscribe people by accident).
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  const sub = await findByToken(token)
  if (!sub || !token) return invalid()

  if (sub.status !== 'active') {
    return page({
      title: 'Already unsubscribed',
      body: `<h1>You're already unsubscribed</h1>
<p><strong>${esc(mask(sub.email))}</strong> no longer receives ${esc(listName(sub))}.</p>
<div class="row">${form(token, 'resubscribe', 'Re-subscribe', 'ghost')}<a class="btn ghost" href="/">Go to taggroup.in</a></div>`,
    })
  }

  return page({
    title: 'Unsubscribe',
    body: `<h1>Unsubscribe from ${esc(listName(sub))}?</h1>
<p>You'll stop receiving ${esc(listName(sub))} at <strong>${esc(mask(sub.email))}</strong>.${sub.list ? ' Any other TAG newsletter you subscribe to is not affected.' : ''}</p>
<div class="row">${form(token, 'unsubscribe', 'Yes, unsubscribe me', 'primary')}<a class="btn ghost" href="/">Keep my subscription</a></div>
<p class="small">Questions? Write to <a href="mailto:contact@taggroup.in">contact@taggroup.in</a>.</p>`,
  })
}

// 1) The confirmation / re-subscribe buttons on the page above (form post → HTML page).
// 2) RFC 8058 one-click unsubscribe from Gmail / Apple Mail (body "List-Unsubscribe=One-Click" → empty 200).
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  let fields = new URLSearchParams()
  try { fields = new URLSearchParams(await request.text()) } catch {}
  const action = fields.get('action')

  if (!action) {
    // Mail-client one-click unsubscribe.
    const ok = !!token && UUID.test(token) && (await setStatus(token, 'unsubscribed'))
    return new Response(null, { status: ok ? 200 : 400 })
  }

  const sub = await findByToken(token)
  if (!sub || !token) return invalid()

  if (action === 'resubscribe') {
    const ok = await setStatus(token, 'active')
    if (!ok) return invalid()
    return page({
      title: 'Subscription restored',
      body: `<h1>Welcome back</h1>
<p><strong>${esc(mask(sub.email))}</strong> is subscribed to ${esc(listName(sub))} again. You'll receive the next issue as usual.</p>
<div class="row"><a class="btn primary" href="/insights">Read the latest insights</a></div>`,
    })
  }

  const ok = await setStatus(token, 'unsubscribed')
  if (!ok) return invalid()
  return page({
    title: 'Unsubscribed',
    body: `<h1>You've been unsubscribed</h1>
<p><strong>${esc(mask(sub.email))}</strong> will no longer receive ${esc(listName(sub))}. It may take a few minutes for e-mails already on their way to stop.</p>
<p>Sorry to see you go — thank you for reading.</p>
<div class="row">${form(token, 'resubscribe', 'Unsubscribed by mistake? Re-subscribe', 'ghost')}<a class="btn ghost" href="/">Go to taggroup.in</a></div>`,
  })
}
