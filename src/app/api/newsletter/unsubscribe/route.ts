import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Sub = { email: string; status: string }

async function findByToken(token: string | null): Promise<Sub | null> {
  if (!token || !UUID.test(token)) return null
  const { data } = await createAdminClient().from('subscribers').select('email, status').eq('unsubscribe_token', token).maybeSingle()
  return (data as Sub) ?? null
}

async function setStatus(token: string, status: 'active' | 'unsubscribed') {
  const { data, error } = await createAdminClient().from('subscribers').update({ status }).eq('unsubscribe_token', token).select('id')
  return !error && !!data?.length
}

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
<p><strong>${esc(mask(sub.email))}</strong> no longer receives TAG Insights newsletters or the TAG Daily Briefing.</p>
<div class="row">${form(token, 'resubscribe', 'Re-subscribe', 'ghost')}<a class="btn ghost" href="/">Go to taggroup.in</a></div>`,
    })
  }

  return page({
    title: 'Unsubscribe',
    body: `<h1>Unsubscribe from TAG Insights?</h1>
<p>You'll stop receiving our newsletters and the TAG Daily Briefing at <strong>${esc(mask(sub.email))}</strong>.</p>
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
<p><strong>${esc(mask(sub.email))}</strong> is subscribed to TAG Insights again. You'll receive our next newsletter as usual.</p>
<div class="row"><a class="btn primary" href="/insights">Read the latest insights</a></div>`,
    })
  }

  const ok = await setStatus(token, 'unsubscribed')
  if (!ok) return invalid()
  return page({
    title: 'Unsubscribed',
    body: `<h1>You've been unsubscribed</h1>
<p><strong>${esc(mask(sub.email))}</strong> will no longer receive TAG Insights newsletters or the TAG Daily Briefing. It may take a few minutes for e-mails already on their way to stop.</p>
<p>Sorry to see you go — thank you for reading.</p>
<div class="row">${form(token, 'resubscribe', 'Unsubscribed by mistake? Re-subscribe', 'ghost')}<a class="btn ghost" href="/">Go to taggroup.in</a></div>`,
  })
}
