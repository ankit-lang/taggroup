'use server'

import { requireAdmin } from '@/lib/auth/admin'
import { translateToKorean } from '@/lib/translate'

/** Admin "Translate from English" button: returns Korean for the given English fields (nothing is saved). */
export async function translateDraftToKorean(fields: Record<string, string | string[] | null>) {
  const auth = await requireAdmin('editor')
  if ('error' in auth) return { ko: {}, error: auth.error }
  return translateToKorean(fields)
}
