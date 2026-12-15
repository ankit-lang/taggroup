'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth/admin'
import { createClient } from '@/lib/supabase/server'
import { deleteCloudinaryFile } from '@/lib/cloudinary'
import { MEDIA_KO_FIELDS, isMediaKind, type MediaItem } from '@/lib/media'
import { fillKorean } from '@/lib/translate'

type Result = { success: true; message: string } | { success: false; error: string }

const HINT = ' Run supabase/migrations/12_meridian_and_media.sql in the Supabase SQL editor.'
const dbMsg = (m: string) =>
  /media_items/.test(m) && /does not exist|schema cache/.test(m) ? m + HINT
  : /'ko' column/.test(m) ? m + ' Run supabase/migrations/13_korean_content.sql in the Supabase SQL editor.'
  : m

function done() {
  revalidatePath('/media')
  revalidatePath('/admin/media')
}

/** Public: published items, featured first, then newest. */
export async function getMediaItems(): Promise<MediaItem[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('media_items')
    .select('*')
    .eq('status', 'published')
    .order('featured', { ascending: false })
    .order('event_date', { ascending: false })
  if (error) {
    console.error('getMediaItems:', error.message)
    return []
  }
  return (data || []) as MediaItem[]
}

export async function getAdminMediaItems(): Promise<{ items: MediaItem[]; error?: string }> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { items: [], error: auth.error }
  const { data, error } = await auth.supabase.from('media_items').select('*').order('event_date', { ascending: false })
  if (error) return { items: [], error: dbMsg(error.message) }
  return { items: (data || []) as MediaItem[] }
}

export type MediaInput = Omit<MediaItem, 'id' | 'created_at'>

function clean(i: MediaInput) {
  if (!isMediaKind(i.kind)) return { error: 'Choose a type.' }
  if (!i.title?.trim()) return { error: 'Enter a title.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.event_date || '')) return { error: 'Choose a date.' }
  const link = i.link_url?.trim() || null
  if (link && !/^(https?:\/\/|\/)/.test(link)) return { error: 'The link must start with https:// (or / for a page on this site).' }
  const t = (v: string | null | undefined, max = 4000) => v?.trim().slice(0, max) || null
  return {
    row: {
      kind: i.kind,
      title: i.title.trim().slice(0, 300),
      event_date: i.event_date,
      outlet: t(i.outlet, 300),
      people: t(i.people, 300),
      summary: t(i.summary),
      link_url: link,
      link_label: link ? t(i.link_label, 60) : null,
      photos: (i.photos || []).filter(p => /^(https:\/\/|\/)/.test(p)).slice(0, 12),
      featured: !!i.featured,
      status: i.status === 'draft' ? 'draft' : 'published',
    },
  }
}

export async function createMediaItem(input: MediaInput): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const c = clean(input)
  if ('error' in c) return { success: false, error: c.error! }
  const k = await fillKorean(MEDIA_KO_FIELDS, c.row, input.ko)
  const { error } = await auth.supabase.from('media_items').insert({ ...c.row, ko: k.ko })
  if (error) return { success: false, error: dbMsg(error.message) }
  done()
  return { success: true, message: `“${c.row.title}” added.${k.warning ? ` Korean not translated: ${k.warning}` : ''}` }
}

/** Saves an item; photos removed from it are deleted from Cloudinary. */
export async function updateMediaItem(id: string, input: MediaInput): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const c = clean(input)
  if ('error' in c) return { success: false, error: c.error! }
  const { data: before } = await auth.supabase.from('media_items').select('*').eq('id', id).maybeSingle()
  const k = await fillKorean(MEDIA_KO_FIELDS, c.row, input.ko, before ? { en: before, ko: before.ko } : null)
  const { data, error } = await auth.supabase.from('media_items').update({ ...c.row, ko: k.ko }).eq('id', id).select('id')
  if (error) return { success: false, error: dbMsg(error.message) }
  if (!data?.length) return { success: false, error: 'Nothing changed — the database refused the update.' }
  const removed = ((before?.photos as string[]) || []).filter(p => !c.row.photos.includes(p))
  await Promise.all(removed.map(p => deleteCloudinaryFile(p)))
  done()
  return { success: true, message: `“${c.row.title}” saved.${k.warning ? ` Korean not translated: ${k.warning}` : ''}` }
}

export async function deleteMediaItem(id: string): Promise<Result> {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { success: false, error: auth.error }
  const { data, error } = await auth.supabase.from('media_items').delete().eq('id', id).select('title, photos')
  if (error) return { success: false, error: dbMsg(error.message) }
  if (!data?.length) return { success: false, error: 'Nothing deleted — the database refused the change.' }
  await Promise.all(((data[0].photos as string[]) || []).map(p => deleteCloudinaryFile(p)))
  done()
  return { success: true, message: `Deleted “${data[0].title}”.` }
}
