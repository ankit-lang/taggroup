'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/admin'
import { createAdminClient } from '@/lib/supabase/admin'
import { renderNewsletterEmail } from '@/lib/newsletter/email-template'
import { NEWSLETTERS, isNewsletterKey, type NewsletterKey } from '@/lib/newsletters'
import { listRecipients, prepareArchivedHtmlForEmail, sendToRecipients, todayIndia } from '@/lib/newsletter-lists'
import { buildUnsubscribeHeaders, sendEmail } from '@/lib/email'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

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
    fromName: NEWSLETTERS[list].name,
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

export async function sendTestNewsletter(formData: FormData) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }

  const to = String(formData.get('to') || '').trim().toLowerCase()
  const list = formData.get('newsletter')
  const subject = String(formData.get('subject') || '').trim()
  const content = String(formData.get('content') || '')
  const image_url = (formData.get('image_url') as string) || null

  if (!EMAIL_RE.test(to)) return { success: false, error: 'Enter a valid test e-mail address.' }
  if (!subject || !content) return { success: false, error: 'Subject and content are required.' }

  const fromName = isNewsletterKey(list) ? NEWSLETTERS[list].name : undefined
  const res = await sendEmail({
    to,
    subject,
    html: renderNewsletterEmail({ subject, contentHtml: content, imageUrl: image_url, unsubscribeUrl: null, recipient: to }),
    fromName,
    headers: buildUnsubscribeHeaders(null),
  })
  if (!res.success) {
    return { success: false, error: 'Failed to send test e-mail. Check your Resend / SMTP settings.' }
  }
  return { success: true, message: `Test e-mail sent to ${to} (subscribers were not notified).` }
}

export async function sendTestArchivedIssue(id: string, toRaw: string) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }

  const to = toRaw.trim().toLowerCase()
  if (!EMAIL_RE.test(to)) return { success: false, error: 'Enter a valid test e-mail address.' }

  const { data: issue, error } = await auth.supabase
    .from('newsletter_issues')
    .select('title, html, newsletter')
    .eq('id', id)
    .single()
  if (error || !issue) return { success: false, error: 'Issue not found.' }

  const fromName = isNewsletterKey(issue.newsletter) ? NEWSLETTERS[issue.newsletter].name : undefined
  const prepared = prepareArchivedHtmlForEmail(issue.html)
  const res = await sendEmail({
    to,
    subject: issue.title,
    html: prepared.html,
    attachments: prepared.attachments.length ? prepared.attachments : undefined,
    fromName,
    headers: buildUnsubscribeHeaders(null),
  })
  if (!res.success) {
    return { success: false, error: 'Failed to send test e-mail. Check your Resend / SMTP settings.' }
  }
  return { success: true, message: `Sent “${issue.title}” to ${to} only (subscribers were not notified).` }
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
