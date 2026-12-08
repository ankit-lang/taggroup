'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/admin'
import { createAdminClient } from '@/lib/supabase/admin'
import { renderNewsletterEmail } from '@/lib/newsletter/email-template'
import { NEWSLETTERS, isNewsletterKey, type NewsletterKey } from '@/lib/newsletters'
import { listRecipients, sendToRecipients, subscribe, todayIndia } from '@/lib/newsletter-lists'

/**
 * Composes and sends an issue to ONE newsletter list (Super Admins only), then archives it.
 * formData: newsletter ('capital_growth' | 'tax_finance'), subject, content (HTML), image_url?
 */
export async function dispatchNewsletter(formData: FormData) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }

  const list = formData.get('newsletter')
  const subject = String(formData.get('subject') || '').trim()
  const content = String(formData.get('content') || '')
  const image_url = (formData.get('image_url') as string) || null
  if (!isNewsletterKey(list)) return { success: false, error: 'Choose which newsletter this issue is for.' }
  if (!subject || !content) return { success: false, error: 'Subject and content are required.' }

  let recipients: Map<string, string>
  try {
    recipients = await listRecipients(auth.supabase, list)
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) }
  }
  if (!recipients.size) return { success: false, error: `${NEWSLETTERS[list].name} has no active subscribers.` }

  const { sent, failed } = await sendToRecipients({
    recipients,
    subject,
    html: unsubscribeUrl => renderNewsletterEmail({ subject, contentHtml: content, imageUrl: image_url, unsubscribeUrl }),
  })
  if (!sent) {
    return { success: false, error: `Failed to send to all ${recipients.size} subscriber(s). Check the SMTP settings (EMAIL_HOST / EMAIL_USER / EMAIL_PASS).` }
  }

  // Archive (service key: the archive is written only by trusted server code).
  const { error: archiveError } = await createAdminClient()
    .from('newsletter_issues')
    .insert({
      newsletter: list,
      title: subject,
      html: renderNewsletterEmail({ subject, contentHtml: content, imageUrl: image_url, unsubscribeUrl: null }),
      source: 'admin',
      issue_date: todayIndia(),
      status: 'sent',
      sent_count: sent,
      failed_count: failed.length,
    })
  revalidatePath('/admin/newsletter')

  const name = NEWSLETTERS[list].name
  return {
    success: true,
    message:
      (failed.length ? `Sent to ${sent} of ${recipients.size} ${name} subscribers. Failed: ${failed.join(', ')}` : `Sent to all ${sent} ${name} subscriber(s).`) +
      (archiveError ? ` (Not archived: ${archiveError.message})` : ''),
  }
}

/** Public sign-up (publications page form). Adds the e-mail to the ticked lists only. */
export async function subscribeNewsletter(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { success: false, message: 'Please enter a valid e-mail address.' }
  let lists: NewsletterKey[] = []
  try {
    lists = (JSON.parse(String(formData.get('newsletters') || '[]')) as unknown[]).filter(isNewsletterKey)
  } catch {}
  if (!lists.length) return { success: false, message: 'Please choose at least one newsletter.' }

  const { error } = await subscribe(createAdminClient(), lists, { email, source: 'website' })
  if (error) {
    console.error('Newsletter subscribe error:', error)
    return { success: false, message: 'Failed to subscribe. Please try again.' }
  }
  return { success: true, message: `Subscribed to ${lists.map(k => NEWSLETTERS[k].name).join(' and ')}.` }
}

export type IssueRow = {
  id: string
  newsletter: NewsletterKey
  title: string
  issue_date: string
  source: 'gmail' | 'admin' | 'auto'
  status: 'sending' | 'sent' | 'failed'
  sent_count: number
  failed_count: number
}

/** Archived issues (no HTML) for the admin list; newest first. */
export async function getIssues(): Promise<{ issues: IssueRow[]; error?: string }> {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { issues: [], error: auth.error }
  const { data, error } = await auth.supabase
    .from('newsletter_issues')
    .select('id, newsletter, title, issue_date, source, status, sent_count, failed_count')
    .order('issue_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) return { issues: [], error: error.message }
  return { issues: (data || []) as IssueRow[] }
}

export async function deleteIssue(id: string) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }
  const { data, error } = await auth.supabase.from('newsletter_issues').delete().eq('id', id).select('id')
  if (error) return { success: false, error: error.message }
  if (!data?.length) return { success: false, error: 'Nothing deleted.' }
  revalidatePath('/admin/newsletter')
  return { success: true, message: 'Issue removed from the archive.' }
}
