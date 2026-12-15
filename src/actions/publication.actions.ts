'use server'

import { requireAdmin } from '@/lib/auth/admin'
import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { deleteCloudinaryFile } from '@/lib/cloudinary'
import { blogStatus, fromIstInputValue, type BlogStatus } from '@/lib/blog-schedule'
import { fillKorean } from '@/lib/translate'
import { PUBLICATION_KO_FIELDS } from '@/lib/publication-i18n'

/** Korean typed in the editor (ko_title / ko_content); empty fields are translated on save. */
const koFromForm = (f: FormData) => ({ title: (f.get('ko_title') as string) || '', content: (f.get('ko_content') as string) || '' })

const MIGRATION_HINT = ' — run supabase/migrations/10_publications_editing_scheduling.sql in the Supabase SQL editor.'

function missingPublishedAt(error: { message?: string } | null) {
  return !!error?.message && /published_at|updated_at/i.test(error.message)
}

/** Public list: published publications whose date has arrived (scheduled ones stay hidden). */
export async function getPublications({ search = '', category = '', sort = 'desc' }) {
  const supabase = await createClient()

  const run = (scheduling: boolean) => {
    let query = supabase.from('publications').select('*').eq('status', 'published')
    if (scheduling) query = query.lte('published_at', new Date().toISOString())
    if (search) query = query.ilike('title', `%${search}%`)
    if (category && category !== 'All') query = query.eq('category', category)
    return query.order(scheduling ? 'published_at' : 'created_at', { ascending: sort === 'asc' })
  }

  // Falls back to the old query until migration 10 adds published_at.
  let { data, error } = await run(true)
  if (missingPublishedAt(error)) ({ data, error } = await run(false))
  if (error) {
    console.error('Error fetching publications:', error.message || error)
    return []
  }
  return data ?? []
}

export async function getPublicationBySlug(slug: string) {
  const supabase = await createClient()
  const run = (scheduling: boolean) => {
    let q = supabase.from('publications').select('*').eq('slug', slug).eq('status', 'published')
    if (scheduling) q = q.lte('published_at', new Date().toISOString())
    return q.maybeSingle()
  }
  let { data, error } = await run(true)
  if (missingPublishedAt(error)) ({ data, error } = await run(false))

  if (error) {
    console.error('Error fetching publication:', error)
    return null
  }
  return data
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

/** Every publication (drafts, scheduled, published) for the admin list. */
export async function getAdminPublications() {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return []
  const { data, error } = await auth.supabase.from('publications').select('*').order('created_at', { ascending: false })
  if (error) {
    console.error('Error fetching publications:', error.message || error)
    return []
  }
  return data ?? []
}

export async function getPublicationForEdit(id: string) {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { publication: null, error: auth.error }
  const { data, error } = await auth.supabase.from('publications').select('*').eq('id', id).maybeSingle()
  if (error) return { publication: null, error: error.message }
  return { publication: data, error: data ? null : 'Publication not found.' }
}

/**
 * status + published_at from the form, same rules as blog posts:
 *  - Publish now: dated now (an already-live publication keeps its date when edited).
 *  - Schedule:    chosen IST date — future → scheduled, past → live now with that date.
 *  - Draft:       keeps the chosen / existing date for later.
 */
function resolvePublishing(
  formData: FormData,
  existing?: { status?: string | null; published_at?: string | null }
): { status: 'draft' | 'published'; published_at: string | null } | { error: string } {
  const intent = formData.get('intent') === 'draft' ? 'draft' : 'publish'
  const mode = formData.get('publish_mode') === 'schedule' ? 'schedule' : 'now'
  let chosen: string | null = null
  if (mode === 'schedule') {
    chosen = fromIstInputValue((formData.get('published_at') as string | null) ?? '')
    if (!chosen) return { error: 'Pick a valid publishing date and time.' }
  }
  if (intent === 'draft') return { status: 'draft', published_at: chosen ?? existing?.published_at ?? null }
  if (chosen) return { status: 'published', published_at: chosen }
  const wasLive = existing && blogStatus(existing) === 'published'
  return { status: 'published', published_at: wasLive && existing?.published_at ? existing.published_at : new Date().toISOString() }
}

function describe(status: BlogStatus) {
  return status === 'scheduled' ? 'scheduled' : status === 'published' ? 'published' : 'saved as draft'
}

function revalidatePublications(slug?: string | null) {
  revalidatePath('/publications')
  revalidatePath('/admin/publications')
  if (slug) revalidatePath(`/publications/${slug}`)
}

export async function createPublication(formData: FormData) {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const { supabase, userId } = auth
  const user = { id: userId }

  // Extract data
  const title = formData.get('title') as string
  const content = formData.get('content') as string
  const category = formData.get('category') as string || 'General'
  const pub = resolvePublishing(formData)
  if ('error' in pub) return { success: false, error: pub.error }
  const status = pub.status
  const image_url = formData.get('image_url') as string || null
  const pdf_url = formData.get('pdf_url') as string || null
  const meta_title = formData.get('meta_title') as string || title
  const meta_description = formData.get('meta_description') as string || ''
  const meta_keywords = formData.get('meta_keywords') as string || ''
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')

  if (!title || !content) return { success: false, error: 'Title and content are required.' }

  // Insert. If the database is missing an optional column (e.g. pdf_url before
  // supabase/migrations/04_publications_pdf_url.sql is run), save without it
  // instead of failing, and warn the admin.
  const row: Record<string, unknown> = {
    title,
    slug,
    content,
    category,
    image_url,
    pdf_url,
    meta_title,
    meta_description,
    meta_keywords,
    author_id: user.id,
    status,
    published_at: pub.published_at,
  }
  const korean = await fillKorean(PUBLICATION_KO_FIELDS, { title, content }, koFromForm(formData))
  row.ko = korean.ko
  const OPTIONAL = ['pdf_url', 'image_url', 'meta_title', 'meta_description', 'meta_keywords', 'ko']
  const dropped: string[] = []
  let data = null
  let error = null
  for (let attempt = 0; attempt <= OPTIONAL.length + 1; attempt++) {
    ;({ data, error } = await supabase.from('publications').insert([row]).select('*'))
    if (error && missingPublishedAt(error) && row.published_at && new Date(row.published_at as string) > new Date()) {
      return { success: false, error: 'Scheduling needs a database update' + MIGRATION_HINT }
    }
    if (error && missingPublishedAt(error) && 'published_at' in row) { delete row.published_at; continue }
    const missing = error?.message.match(/Could not find the '(\w+)' column/)?.[1]
    if (!missing || !OPTIONAL.includes(missing) || !(missing in row)) break
    delete row[missing]
    dropped.push(missing)
  }

  if (error) {
    console.error(error)
    return { success: false, error: error.message }
  }

  revalidatePublications(slug)

  const saved = Array.isArray(data) ? data[0] : data
  const finalStatus = blogStatus(saved || { status, published_at: pub.published_at })
  const message = `Publication ${describe(finalStatus)}.`

  const missingCols = dropped.filter(c => c !== 'ko')
  const warning = [
    missingCols.length
      ? `Published, but the database has no ${missingCols.join(', ')} column, so ${missingCols.includes('pdf_url') ? 'the PDF link was' : 'those fields were'} not saved. Run supabase/migrations/04_publications_pdf_url.sql in Supabase, then edit the publication to add it.`
      : '',
    dropped.includes('ko') ? 'Korean version not saved: run supabase/migrations/14_publications_korean.sql in Supabase.' : korean.warning ? `Korean not translated: ${korean.warning}` : '',
  ].filter(Boolean).join(' ') || undefined
  return { success: true, data, warning, message, status: finalStatus, published_at: pub.published_at }
}

export async function updatePublication(id: string, formData: FormData) {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false as const, error: auth.error }
  const { supabase } = auth

  const { data: existing, error: loadError } = await supabase
    .from('publications')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (loadError) return { success: false as const, error: loadError.message }
  if (!existing) return { success: false as const, error: 'Publication not found (it may have been deleted).' }

  const title = ((formData.get('title') as string) || '').trim()
  const content = (formData.get('content') as string) || ''
  if (!title || !content.trim()) return { success: false as const, error: 'Title and content are required.' }

  const pub = resolvePublishing(formData, existing)
  if ('error' in pub) return { success: false as const, error: pub.error }
  if (!('published_at' in existing) && pub.published_at && new Date(pub.published_at) > new Date()) {
    return { success: false as const, error: 'Scheduling needs a database update' + MIGRATION_HINT }
  }

  const image_url = (formData.get('image_url') as string) || null
  const pdf_url = (formData.get('pdf_url') as string) || null
  const update: Record<string, unknown> = {
    title,
    content,
    category: (formData.get('category') as string) || 'General',
    image_url,
    pdf_url,
    meta_title: (formData.get('meta_title') as string) || title,
    meta_description: (formData.get('meta_description') as string) || '',
    meta_keywords: (formData.get('meta_keywords') as string) || '',
    status: pub.status,
  }
  // Korean (migration 14): translate empty fields, refresh ones whose English changed.
  let koWarning: string | undefined
  if ('ko' in existing) {
    const korean = await fillKorean(PUBLICATION_KO_FIELDS, { title, content }, koFromForm(formData), { en: existing, ko: existing.ko })
    update.ko = korean.ko
    koWarning = korean.warning
  }
  // Only write columns the table has (published_at/updated_at arrive with migration 10).
  if ('published_at' in existing) update.published_at = pub.published_at
  if ('updated_at' in existing) update.updated_at = new Date().toISOString()
  for (const k of ['pdf_url', 'image_url', 'meta_title', 'meta_description', 'meta_keywords']) {
    if (!(k in existing)) delete update[k]
  }

  const { data, error } = await supabase.from('publications').update(update).eq('id', id).select('*').maybeSingle()
  if (error) return { success: false as const, error: error.message }
  if (!data) return { success: false as const, error: 'The database did not allow this change.' }

  revalidatePublications(existing.slug)

  // Remove replaced/removed files from Cloudinary (after the save succeeded).
  const replaced = [
    existing.image_url && existing.image_url !== image_url ? existing.image_url : null,
    existing.pdf_url && existing.pdf_url !== pdf_url ? existing.pdf_url : null,
  ].filter(Boolean) as string[]
  if (replaced.length) {
    const results = await Promise.all(replaced.map(f => deleteCloudinaryFile(f)))
    if (results.some(r => !r.ok)) console.error('Cloudinary cleanup failed:', results.filter(r => !r.ok))
  }

  const status = blogStatus(data)
  return { success: true as const, message: `Publication updated and ${describe(status)}.`, warning: koWarning ? `Korean not translated: ${koWarning}` : undefined, ko: (data.ko as { title?: string; content?: string } | undefined) ?? null, status, published_at: (data.published_at as string | null) ?? null, slug: data.slug as string }
}

export async function deletePublication(id: string) {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const supabase = auth.supabase

  // Remember the files before the row is gone
  const { data: existing } = await supabase.from('publications').select('image_url, pdf_url').eq('id', id).maybeSingle()

  const { error } = await supabase.from('publications').delete().eq('id', id)
  if (error) return { success: false, error: error.message }

  revalidatePath('/publications')
  revalidatePath('/admin/publications')

  // Then remove its PDF and cover image from Cloudinary (only after the delete succeeded)
  const files = [existing?.pdf_url, existing?.image_url].filter(Boolean) as string[]
  const results = await Promise.all(files.map(f => deleteCloudinaryFile(f)))
  const failed = results.filter(r => !r.ok)
  if (failed.length) {
    console.error('Cloudinary cleanup failed:', failed)
    return { success: true, warning: `Publication deleted, but ${failed.length} file(s) could not be removed from Cloudinary (${failed.map(f => f.error).join('; ')}). Delete them manually in the Media Library.` }
  }

  return { success: true }
}
