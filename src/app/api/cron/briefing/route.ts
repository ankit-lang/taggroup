import { runScheduledEdition, type RunMode } from '@/lib/briefing/auto'
import type { EditionKey } from '@/lib/briefing/schema'

export const dynamic = 'force-dynamic'
// Research + writing with Google Search takes 1–3 minutes.
export const maxDuration = 300

/**
 * Called by Vercel Cron every Tuesday and Friday at 12:00 IST (see vercel.json).
 * Vercel sends "Authorization: Bearer <CRON_SECRET>".
 *
 * Manual run (same secret), e.g. to test a Friday edition on any day:
 *   curl -H "Authorization: Bearer $CRON_SECRET" "https://taggroup.in/api/cron/briefing?edition=capital_growth&mode=test"
 * Add &dry=1 to get the e-mail HTML back without sending anything.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const params = new URL(request.url).searchParams
  const edition = params.get('edition')
  const mode = params.get('mode')
  const result = await runScheduledEdition({
    edition: edition === 'tax_finance' || edition === 'capital_growth' ? (edition as EditionKey) : undefined,
    mode: mode === 'test' || mode === 'live' ? (mode as RunMode) : undefined,
    dryRun: params.get('dry') === '1',
  })
  if (result.html) return new Response(result.html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  return Response.json(result, { status: result.ok ? 200 : 500 })
}
