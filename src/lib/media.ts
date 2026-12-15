/** Media items (press, speaking, articles, recognition) — public.media_items. Safe for client components. */

export const MEDIA_KINDS = {
  press: { label: 'Press & media', short: 'Press', ko: '언론 보도', koShort: '언론' },
  speaking: { label: 'Speaking & events', short: 'Speaking', ko: '강연 및 행사', koShort: '강연' },
  article: { label: 'Articles & publications', short: 'Articles', ko: '기고 및 출판', koShort: '기고' },
  recognition: { label: 'Recognition', short: 'Recognition', ko: '수상 및 인정', koShort: '수상' },
} as const

export const kindLabel = (k: MediaKind, locale: string, short = false) =>
  locale === 'ko' ? (short ? MEDIA_KINDS[k].koShort : MEDIA_KINDS[k].ko) : short ? MEDIA_KINDS[k].short : MEDIA_KINDS[k].label

export type MediaKind = keyof typeof MEDIA_KINDS
export const MEDIA_KIND_KEYS = Object.keys(MEDIA_KINDS) as MediaKind[]
export const isMediaKind = (v: unknown): v is MediaKind => typeof v === 'string' && v in MEDIA_KINDS

export type MediaItem = {
  id: string
  kind: MediaKind
  title: string
  event_date: string // YYYY-MM-DD
  outlet: string | null
  people: string | null
  summary: string | null
  link_url: string | null
  link_label: string | null
  photos: string[]
  featured: boolean
  status: 'published' | 'draft'
  created_at: string
  /** Korean versions (migration 13); a missing field falls back to English. */
  ko?: MediaKo | null
}

export type MediaKo = { title?: string; outlet?: string; people?: string; summary?: string; link_label?: string }
export const MEDIA_KO_FIELDS = ['title', 'outlet', 'people', 'summary', 'link_label'] as const

/** The item as shown in the given site language (Korean falls back to English field by field). */
export function localizeMedia(i: MediaItem, locale: string): MediaItem {
  if (locale !== 'ko' || !i.ko) return i
  const k = i.ko
  return { ...i, title: k.title || i.title, outlet: k.outlet || i.outlet, people: k.people || i.people, summary: k.summary || i.summary, link_label: k.link_label || i.link_label }
}

/** "2026-04-21" → "April 2026" (or "2026년 4월" in Korean) */
export function mediaMonth(date: string, locale = 'en') {
  const [y, m] = date.split('-').map(Number)
  if (locale === 'ko') return `${y}년 ${m}월`
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
