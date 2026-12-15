/** Korean versions of publications (migration 14). Safe for client components. */

export type PublicationKo = { title?: string; content?: string }
export const PUBLICATION_KO_FIELDS = ['title', 'content'] as const

/** The publication as shown in the given site language (Korean falls back to English field by field). */
export function localizePublication<T extends { title: string; content: string; ko?: PublicationKo | null }>(p: T, locale: string): T {
  if (locale !== 'ko' || !p.ko) return p
  return { ...p, title: p.ko.title || p.title, content: p.ko.content || p.content }
}
