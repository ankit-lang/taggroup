/**
 * The site's two newsletters. Each has its own, independent subscriber list
 * (public.newsletter_subscribers, one row per newsletter + e-mail) and its own archive
 * of sent issues (public.newsletter_issues). Keys match the weekly briefing editions
 * in lib/briefing/schema.ts.
 *
 * Safe to import from client components.
 */
export const NEWSLETTERS = {
  capital_growth: {
    key: 'capital_growth',
    name: 'TAG Capital & Growth',
    day: 'Every Friday',
    description: 'Receive insights on capital, business and growth every Friday.',
    /** Lower-case fragments that identify an incoming e-mail as this newsletter. */
    subjects: ['tag capital & growth', 'tag capital and growth'],
  },
  tax_finance: {
    key: 'tax_finance',
    name: 'TAG Tax & Finance',
    day: 'Every Tuesday',
    description: 'Receive the latest tax, finance and regulatory updates every Tuesday.',
    subjects: ['tag tax and finance', 'tag tax & finance'],
  },
} as const

export type NewsletterKey = keyof typeof NEWSLETTERS
export const NEWSLETTER_KEYS = Object.keys(NEWSLETTERS) as NewsletterKey[]

export function isNewsletterKey(v: unknown): v is NewsletterKey {
  return typeof v === 'string' && v in NEWSLETTERS
}

/** Which newsletter an e-mail subject belongs to ("Fwd: TAG Tax and Finance — 01 Dec" → tax_finance), or null. */
export function newsletterForSubject(subject: string): NewsletterKey | null {
  const s = subject.toLowerCase()
  return NEWSLETTER_KEYS.find(k => NEWSLETTERS[k].subjects.some(f => s.includes(f))) ?? null
}

/** Parses a pasted list of e-mails (comma / semicolon / newline / "Name <email>"). */
export function parseEmailList(text: string) {
  const found = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []
  return [...new Set(found.map(e => e.toLowerCase()))]
}
