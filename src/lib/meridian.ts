/**
 * Meridian — TAG Group's monthly Tax & Regulatory newsletter (PDF), stored in public.meridian_issues.
 * PDFs live in Cloudinary as raw uploads; the same PDF is also uploaded as an image so page 1
 * can be delivered as the cover. Safe to import from client components.
 */

export type MeridianIssue = {
  id: string
  issue_month: string // YYYY-MM-01
  title: string
  coverage: string | null
  summary: string | null
  highlights: string[]
  pdf_url: string
  pdf_bytes: number | null
  page_count: number | null
  cover_url: string | null
  status: 'published' | 'draft'
  created_at: string
  /** Korean versions (migration 13); a missing field falls back to English. */
  ko?: MeridianKo | null
}

export type MeridianKo = { title?: string; coverage?: string; summary?: string; highlights?: string[] }
export const MERIDIAN_KO_FIELDS = ['title', 'coverage', 'summary', 'highlights'] as const

/** The issue as shown in the given site language (Korean falls back to English field by field). */
export function localizeIssue(i: MeridianIssue, locale: string): MeridianIssue {
  if (locale !== 'ko' || !i.ko) return i
  const k = i.ko
  const hl = k.highlights?.filter(Boolean) ?? []
  return { ...i, title: k.title || i.title, coverage: k.coverage || i.coverage, summary: k.summary || i.summary, highlights: hl.length ? hl : i.highlights }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-11-01" → "November 2026" (or "2026년 11월" in Korean) */
export function monthLabel(issueMonth: string, locale = 'en') {
  const [y, m] = issueMonth.split('-').map(Number)
  return locale === 'ko' ? `${y}년 ${m}월` : `${MONTHS[m - 1]} ${y}`
}

export const issueYear = (issueMonth: string) => Number(issueMonth.slice(0, 4))

/** "4.3 MB" */
export function fileSize(bytes: number | null | undefined) {
  if (!bytes) return null
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`
}

/**
 * Cover image for a PDF uploaded as a Cloudinary *image*: page 1 rendered as JPEG.
 * `secureUrl` is the upload response URL, e.g. https://res.cloudinary.com/<cloud>/image/upload/v1/meridian/covers/x.pdf
 */
export function coverFromImagePdfUrl(secureUrl: string, width = 700) {
  return secureUrl.replace('/image/upload/', `/image/upload/pg_1,w_${width},c_limit,q_auto,f_jpg/`).replace(/\.pdf$/i, '.jpg')
}

/** Download link for a whole year (a ZIP of that year's PDFs, built by Cloudinary). */
export const yearZipHref = (year: number) => `/api/meridian/download?year=${year}`
