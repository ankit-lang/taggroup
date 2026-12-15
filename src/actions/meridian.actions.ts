'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/admin'
import { createClient } from '@/lib/supabase/server'
import { deleteCloudinaryFile } from '@/lib/cloudinary'
import { MERIDIAN_KO_FIELDS, type MeridianIssue, type MeridianKo } from '@/lib/meridian'
import { fillKorean } from '@/lib/translate'

type Result = { success: true; message: string; id?: string } | { success: false; error: string }

const HINT = ' Run supabase/migrations/12_meridian_and_media.sql in the Supabase SQL editor.'
const dbMsg = (m: string) =>
  /meridian_issues/.test(m) && /does not exist|schema cache/.test(m) ? m + HINT
  : /'ko' column/.test(m) ? m + ' Run supabase/migrations/13_korean_content.sql in the Supabase SQL editor.'
  : m

function done() {
  revalidatePath('/')
  revalidatePath('/publications')
  revalidatePath('/admin/meridian')
}

/** Public: published issues, newest first. */
export async function getMeridianIssues(): Promise<MeridianIssue[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('meridian_issues').select('*').eq('status', 'published').order('issue_month', { ascending: false })
  if (error) {
    console.error('getMeridianIssues:', error.message)
    return []
  }
  return (data || []) as MeridianIssue[]
}

/** Admin: every issue, including drafts. */
export async function getAdminMeridianIssues(): Promise<{ issues: MeridianIssue[]; error?: string }> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { issues: [], error: auth.error }
  const { data, error } = await auth.supabase.from('meridian_issues').select('*').order('issue_month', { ascending: false })
  if (error) return { issues: [], error: dbMsg(error.message) }
  return { issues: (data || []) as MeridianIssue[] }
}

export type MeridianInput = {
  issue_month: string // YYYY-MM
  title: string
  coverage?: string
  summary?: string
  highlights?: string[]
  pdf_url?: string
  pdf_bytes?: number | null
  page_count?: number | null
  cover_url?: string | null
  status: 'published' | 'draft'
  /** Korean text typed (or translated) in the admin form; empty fields are translated on save. */
  ko?: MeridianKo
}

function clean(input: MeridianInput) {
  if (!/^\d{4}-\d{2}$/.test(input.issue_month)) return { error: 'Choose the issue month.' }
  if (!input.title.trim()) return { error: 'Enter a title.' }
  const url = (v?: string | null) => (v && /^https:\/\//.test(v) ? v : null)
  return {
    row: {
      issue_month: `${input.issue_month}-01`,
      title: input.title.trim().slice(0, 200),
      coverage: input.coverage?.trim() || null,
      summary: input.summary?.trim() || null,
      highlights: (input.highlights || []).map(h => h.trim()).filter(Boolean).slice(0, 6),
      status: input.status === 'draft' ? 'draft' : 'published',
      ...(input.pdf_url !== undefined ? { pdf_url: url(input.pdf_url) } : {}),
      ...(input.cover_url !== undefined ? { cover_url: url(input.cover_url) } : {}),
      ...(input.pdf_bytes !== undefined ? { pdf_bytes: input.pdf_bytes } : {}),
      ...(input.page_count !== undefined ? { page_count: input.page_count } : {}),
    },
  }
}

export async function createMeridianIssue(input: MeridianInput): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const c = clean(input)
  if ('error' in c) return { success: false, error: c.error! }
  if (!c.row.pdf_url) return { success: false, error: 'Upload the PDF first.' }
  const k = await fillKorean(MERIDIAN_KO_FIELDS, c.row, input.ko)
  const { data, error } = await auth.supabase.from('meridian_issues').insert({ ...c.row, ko: k.ko }).select('id').single()
  if (error) return { success: false, error: error.code === '23505' ? 'There is already an issue for that month — edit it instead.' : dbMsg(error.message) }
  done()
  return { success: true, message: `“${c.row.title}” added.${k.warning ? ` Korean not translated: ${k.warning}` : ''}`, id: data.id }
}

/** Updates an issue. When a new PDF/cover replaces the old one, the old Cloudinary file is deleted. */
export async function updateMeridianIssue(id: string, input: MeridianInput): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const c = clean(input)
  if ('error' in c) return { success: false, error: c.error! }
  const { data: before } = await auth.supabase.from('meridian_issues').select('*').eq('id', id).maybeSingle()
  const k = await fillKorean(MERIDIAN_KO_FIELDS, c.row, input.ko, before ? { en: before, ko: before.ko } : null)
  const { data, error } = await auth.supabase.from('meridian_issues').update({ ...c.row, ko: k.ko }).eq('id', id).select('id')
  if (error) return { success: false, error: error.code === '23505' ? 'There is already an issue for that month.' : dbMsg(error.message) }
  if (!data?.length) return { success: false, error: 'Nothing changed — the database refused the update.' }
  if (before && 'pdf_url' in c.row && c.row.pdf_url && before.pdf_url !== c.row.pdf_url) await deleteCloudinaryFile(before.pdf_url)
  if (before && 'cover_url' in c.row && before.cover_url && before.cover_url !== c.row.cover_url) await deleteCloudinaryFile(before.cover_url)
  done()
  return { success: true, message: `“${c.row.title}” saved.${k.warning ? ` Korean not translated: ${k.warning}` : ''}` }
}

/** Deletes an issue and its files in Cloudinary. */
export async function deleteMeridianIssue(id: string): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const { data, error } = await auth.supabase.from('meridian_issues').delete().eq('id', id).select('title, pdf_url, cover_url')
  if (error) return { success: false, error: dbMsg(error.message) }
  if (!data?.length) return { success: false, error: 'Nothing deleted — the database refused the change.' }
  await Promise.all([deleteCloudinaryFile(data[0].pdf_url), deleteCloudinaryFile(data[0].cover_url)])
  done()
  return { success: true, message: `Deleted “${data[0].title}”.` }
}
