'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/admin'
import { NEWSLETTERS, NEWSLETTER_KEYS, isNewsletterKey, parseEmailList, type NewsletterKey } from '@/lib/newsletters'

/**
 * Admin management of the two independent newsletter lists (public.newsletter_subscribers).
 * Every action works on ONE list; the same e-mail on the other list is never touched.
 * Subscribers are personal data → Super Admins only (also enforced by RLS).
 */

export type ListSubscriber = {
  id: string
  newsletter: NewsletterKey
  email: string
  name: string | null
  company: string | null
  designation: string | null
  status: 'active' | 'unsubscribed'
  source: string | null
  created_at: string
}

export type ListSummary = { key: NewsletterKey; name: string; day: string; active: number; total: number }

type Result = { success: true; message: string } | { success: false; error: string }

const MIGRATION_HINT = 'Run supabase/migrations/11_newsletter_lists.sql in the Supabase SQL editor first.'
const dbError = (message: string) => (/newsletter_subscribers/.test(message) && /does not exist|schema cache/.test(message) ? `${message}. ${MIGRATION_HINT}` : message)

async function auth() {
  const a = await requireAdmin('super_admin')
  return 'error' in a ? { error: a.error as string, supabase: null } : { error: null, supabase: a.supabase }
}

function done() {
  revalidatePath('/admin/subscribers')
  revalidatePath('/admin/newsletter')
}

/** Every subscription row of both lists, plus active/total counts per list. */
export async function getListsOverview(): Promise<{ subscribers: ListSubscriber[]; lists: ListSummary[]; error?: string }> {
  const empty = NEWSLETTER_KEYS.map(key => ({ key, name: NEWSLETTERS[key].name, day: NEWSLETTERS[key].day, active: 0, total: 0 }))
  const { supabase, error } = await auth()
  if (!supabase) return { subscribers: [], lists: empty, error: error! }

  const { data, error: e } = await supabase
    .from('newsletter_subscribers')
    .select('id, newsletter, email, name, company, designation, status, source, created_at')
    .order('created_at', { ascending: false })
    .limit(20000)
  if (e) return { subscribers: [], lists: empty, error: dbError(e.message) }

  const subscribers = (data || []) as ListSubscriber[]
  const lists = empty.map(l => {
    const rows = subscribers.filter(s => s.newsletter === l.key)
    return { ...l, total: rows.length, active: rows.filter(s => s.status === 'active').length }
  })
  return { subscribers, lists }
}

/**
 * Adds pasted e-mails to one list. Addresses already on that list are skipped (no duplicates);
 * people who unsubscribed from it are NOT re-added — use "Re-subscribe" only if they asked.
 */
export async function addEmailsToList(emailsText: string, list: string): Promise<Result> {
  if (!isNewsletterKey(list)) return { success: false, error: 'Unknown newsletter.' }
  const { supabase, error } = await auth()
  if (!supabase) return { success: false, error: error! }
  const emails = parseEmailList(emailsText)
  if (!emails.length) return { success: false, error: 'No valid e-mail addresses found.' }

  const { data: existing, error: e } = await supabase.from('newsletter_subscribers').select('email, status').eq('newsletter', list).in('email', emails)
  if (e) return { success: false, error: dbError(e.message) }
  const known = new Map((existing || []).map(r => [r.email, r.status]))
  const fresh = emails.filter(m => !known.has(m))
  if (fresh.length) {
    const { error: insError } = await supabase.from('newsletter_subscribers').insert(fresh.map(email => ({ newsletter: list, email, status: 'active', source: 'admin' })))
    if (insError) return { success: false, error: dbError(insError.message) }
  }
  done()
  const already = [...known.values()].filter(s => s === 'active').length
  const optedOut = [...known.entries()].filter(([, s]) => s !== 'active').map(([m]) => m)
  return {
    success: true,
    message:
      `${NEWSLETTERS[list].name}: ${fresh.length} added` +
      (already ? `, ${already} already on the list` : '') +
      (optedOut.length ? `. Not re-added because they unsubscribed: ${optedOut.join(', ')}` : '') +
      '.',
  }
}

export async function setListStatus(ids: string[], status: 'active' | 'unsubscribed'): Promise<Result> {
  const { supabase, error } = await auth()
  if (!supabase) return { success: false, error: error! }
  const { data, error: e } = await supabase.from('newsletter_subscribers').update({ status }).in('id', ids).select('id')
  if (e) return { success: false, error: dbError(e.message) }
  if (!data?.length) return { success: false, error: 'Nothing changed — the database refused the update.' }
  done()
  return { success: true, message: `${data.length} subscription(s) marked ${status}.` }
}

/** Removes subscriptions completely (e.g. a typo or a GDPR erasure request). Other list unaffected. */
export async function deleteFromList(ids: string[]): Promise<Result> {
  const { supabase, error } = await auth()
  if (!supabase) return { success: false, error: error! }
  const { data, error: e } = await supabase.from('newsletter_subscribers').delete().in('id', ids).select('id')
  if (e) return { success: false, error: dbError(e.message) }
  if (!data?.length) return { success: false, error: 'Nothing deleted — the database refused the change.' }
  done()
  return { success: true, message: `Deleted ${data.length} subscription(s).` }
}

/** Corrects the e-mail of one subscription (that list only). */
export async function updateListEmail(id: string, emailInput: string): Promise<Result> {
  const { supabase, error } = await auth()
  if (!supabase) return { success: false, error: error! }
  const email = emailInput.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { success: false, error: 'Enter a valid e-mail address.' }

  const { data: row } = await supabase.from('newsletter_subscribers').select('newsletter').eq('id', id).maybeSingle()
  if (!row) return { success: false, error: 'Subscriber not found.' }
  const { data: clash } = await supabase.from('newsletter_subscribers').select('id').eq('newsletter', row.newsletter).eq('email', email).neq('id', id).maybeSingle()
  if (clash) return { success: false, error: `${email} is already on this list.` }

  const { data, error: e } = await supabase.from('newsletter_subscribers').update({ email }).eq('id', id).select('id')
  if (e) return { success: false, error: dbError(e.message) }
  if (!data?.length) return { success: false, error: 'Nothing changed — the database refused the update.' }
  done()
  return { success: true, message: `E-mail changed to ${email}.` }
}
