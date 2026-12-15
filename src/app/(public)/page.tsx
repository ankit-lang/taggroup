import { createClient } from '@supabase/supabase-js'
import type { MeridianIssue } from '@/lib/meridian'
import HomeClient from './home-client'

// The home page stays static; the latest Meridian issues are refreshed at most once a minute
// (and immediately when an issue is added or edited in the admin).
export const revalidate = 60

async function latestMeridianIssues(): Promise<MeridianIssue[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return []
  // Public read (RLS only returns published issues); no cookies, so the page can be cached.
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.from('meridian_issues').select('*').eq('status', 'published').order('issue_month', { ascending: false }).limit(3)
  if (error) {
    console.error('home: latest Meridian issues:', error.message)
    return []
  }
  return (data || []) as MeridianIssue[]
}

export default async function Page() {
  return <HomeClient latestIssues={await latestMeridianIssues()} />
}
