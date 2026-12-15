import crypto from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { parseCloudinaryUrl } from '@/lib/cloudinary'

export const dynamic = 'force-dynamic'

/**
 * GET /api/meridian/download?year=2026 → redirects to a ZIP of every published Meridian PDF of that year.
 * Cloudinary builds the ZIP (generate_archive, signed, valid for one hour), so nothing large passes
 * through this server.
 */
export async function GET(request: Request) {
  const year = Number(new URL(request.url).searchParams.get('year'))
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return new Response('Choose a year.', { status: 400 })

  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  const key = process.env.CLOUDINARY_API_KEY
  const secret = process.env.CLOUDINARY_API_SECRET
  if (!cloud || !key || !secret) return new Response('Downloads are not configured.', { status: 500 })

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meridian_issues')
    .select('pdf_url')
    .eq('status', 'published')
    .gte('issue_month', `${year}-01-01`)
    .lte('issue_month', `${year}-12-01`)
    .order('issue_month')
  if (error) return new Response(error.message, { status: 500 })

  const ids = (data || []).map(r => parseCloudinaryUrl(r.pdf_url)).filter(p => p?.resourceType === 'raw').map(p => p!.publicId)
  if (!ids.length) return new Response(`No Meridian issues for ${year} yet.`, { status: 404 })

  const now = Math.floor(Date.now() / 1000)
  const params: Record<string, string | string[]> = {
    expires_at: String(now + 3600),
    flatten_folders: 'true',
    mode: 'download',
    public_ids: ids,
    target_format: 'zip',
    target_public_id: `TAG_Meridian_${year}`,
    timestamp: String(now),
  }
  const toSign = Object.keys(params).sort().map(k => `${k}=${Array.isArray(params[k]) ? (params[k] as string[]).join(',') : params[k]}`).join('&') + secret
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) (Array.isArray(v) ? v : [v]).forEach(x => q.append(Array.isArray(v) ? `${k}[]` : k, x))
  q.append('api_key', key)
  q.append('signature', crypto.createHash('sha1').update(toSign).digest('hex'))

  return Response.redirect(`https://api.cloudinary.com/v1_1/${cloud}/raw/generate_archive?${q}`, 302)
}
