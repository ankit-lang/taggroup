'use server'

import { requireAdmin } from '@/lib/auth/admin'
import { createClient } from '@/lib/supabase/server'
import { sendEmail } from '@/lib/email'

export async function submitContactForm(formData: FormData) {
  const name = formData.get('name') as string
  const email = formData.get('email') as string
  const phone = formData.get('phone') as string
  const company = formData.get('company') as string
  const message = formData.get('message') as string

  if (!name || !message) {
    return { success: false, error: 'Name and Message are required.' }
  }

  if (!email && !phone) {
    return { success: false, error: 'Please provide either an Email address or a Phone number.' }
  }

  const supabase = await createClient()

  // Insert into DB
  const { error: dbError } = await supabase
    .from('contacts')
    // Ensure the DB table is updated to handle 'phone' and 'company' if necessary.
    .insert([{ name, email: email || null, phone: phone || null, company: company || null, message, status: 'pending' }])

  if (dbError) {
    console.error('Contact DB Insert Error:', dbError)
    return { success: false, error: dbError.message || 'Failed to save contact.' }
  }

  // Dispatch Email Notification to Admin
  const adminEmail = process.env.ADMIN_EMAIL || 'info@taggroup.in'
  
  try {
    await sendEmail({
      to: adminEmail,
      subject: `New Contact Submission from ${name}`,
      html: `<p><strong>Name:</strong> ${name}</p>
             <p><strong>Email:</strong> ${email || 'Not provided'}</p>
             <p><strong>Phone:</strong> ${phone || 'Not provided'}</p>
             <p><strong>Company:</strong> ${company || 'Not provided'}</p>
             <p><strong>Message:</strong><br/>${message.replace(/\n/g, '<br/>')}</p>`,
    })
  } catch (emailErr) {
    console.error('Email send error:', emailErr)
    // Don't fail the whole submission just because email failed (useful for dev environments without SMTP)
    return { success: true, message: 'Message saved, but email notification failed to send.' }
  }

  return { success: true, message: 'Message sent successfully!' }
}

const NO_PERMISSION =
  'The database did not allow this change (session expired, or admin permissions missing). Run supabase/migrations/05_leads_status_admin.sql in the Supabase SQL editor, then sign in again.'

export async function updateInquiryStatus(id: string, table: string, status: string) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }
  if (table !== 'leads') return { success: false, error: 'Unknown inquiry source.' }
  const supabase = auth.supabase
  
  const { data, error } = await supabase
    .from(table)
    .update({ status })
    .eq('id', id)
    .select('id')

  if (error) {
    console.error(`Error updating ${table} status:`, error)
    const hint = /status/i.test(error.message) ? ' Run supabase/migrations/05_leads_status_admin.sql in the Supabase SQL editor.' : ''
    return { success: false, error: error.message + hint }
  }
  // Row-level security makes a blocked update return no rows instead of an error.
  if (!data?.length) return { success: false, error: NO_PERMISSION }

  return { success: true }
}

export async function deleteInquiry(id: string, table: string) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false, error: auth.error }
  if (table !== 'leads') return { success: false, error: 'Unknown inquiry source.' }
  const supabase = auth.supabase
  
  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq('id', id)
    .select('id')

  if (error) {
    console.error(`Error deleting from ${table}:`, error)
    return { success: false, error: error.message }
  }
  if (!data?.length) return { success: false, error: NO_PERMISSION }

  return { success: true }
}

const LEAD_STATUSES = ['new', 'contacted', 'archived'] as const
const EDITABLE_LEAD_FIELDS = ['name', 'email', 'phone', 'company', 'designation', 'service', 'message'] as const
export type LeadEdit = Partial<Record<(typeof EDITABLE_LEAD_FIELDS)[number], string | null>> & { status?: string }

/** Edit a contact inquiry (Super Admins only). Only the listed fields can change. */
export async function updateInquiry(id: string, edit: LeadEdit) {
  const auth = await requireAdmin('super_admin')
  if ('error' in auth) return { success: false as const, error: auth.error }

  const row: Record<string, string | null> = {}
  for (const k of EDITABLE_LEAD_FIELDS) {
    if (k in edit) {
      const v = (edit[k] ?? '').toString().trim()
      row[k] = v === '' ? null : v.slice(0, k === 'message' ? 20000 : 300)
    }
  }
  if ('name' in edit && !row.name) return { success: false as const, error: 'Name cannot be empty.' }
  if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return { success: false as const, error: 'Enter a valid e-mail address.' }
  if (row.email) row.email = row.email.toLowerCase()
  if (edit.status !== undefined) {
    if (!(LEAD_STATUSES as readonly string[]).includes(edit.status)) return { success: false as const, error: 'Unknown status.' }
    row.status = edit.status
  }
  if (Object.keys(row).length === 0) return { success: false as const, error: 'Nothing to save.' }

  const { data, error } = await auth.supabase.from('leads').update(row).eq('id', id).select('*').maybeSingle()
  if (error) return { success: false as const, error: error.message }
  if (!data) return { success: false as const, error: NO_PERMISSION }
  return { success: true as const, data }
}
