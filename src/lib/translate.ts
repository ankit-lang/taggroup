import { CHATBOT } from '@/lib/chatbot/config'

/**
 * English → Korean translation for website content (Meridian issues, media items), using the same
 * OpenAI-compatible model as the chatbot (CHATBOT_API_KEY / CHATBOT_BASE_URL / CHATBOT_MODEL).
 * Server-only. Never throws: returns { error } instead, so a failed translation never blocks a save.
 */

type Fields = Record<string, string | string[] | null | undefined>

/** Quality first (translations are rare), lighter models when the free tier is overloaded. Override with TRANSLATE_MODELS. */
function models() {
  const custom = (process.env.TRANSLATE_MODELS || '').split(',').map(m => m.trim()).filter(Boolean)
  if (custom.length) return custom
  if (CHATBOT.baseUrl.includes('generativelanguage.googleapis.com')) {
    return ['gemini-flash-latest', CHATBOT.model, 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'].filter((m, i, a) => a.indexOf(m) === i)
  }
  return [CHATBOT.model, ...CHATBOT.fallbackModels]
}

const SYSTEM = `You translate website content for TAG Group, an Indian tax and advisory firm, from English into natural, professional Korean for business readers.
Rules:
- Keep proper names of people, firms, courts and institutions recognisable: use the established Korean form if one exists (e.g. 델리 고등법원, 인도 세무당국), otherwise keep the English name.
- Keep legal references, section numbers, form names, case names, currency amounts (₹), percentages and dates exact.
- Write months as "2026년 11월". Keep "TAG", "Meridian" and acronyms (GST, OECD, RBI, CBDT, TNMM, GCC, FTA) as they are.
- Values may contain line breaks, emoji bullets (e.g. 🔹), HTML tags or URLs: keep every one of them exactly where it is and translate only the human-readable text.
- Return ONLY a JSON object with exactly the same keys as the input. Arrays stay arrays of the same length. Empty input values stay empty.`

export async function translateToKorean<T extends Fields>(fields: T): Promise<{ ko: Partial<Record<keyof T, string | string[]>>; error?: string }> {
  const input = Object.fromEntries(Object.entries(fields).filter(([, v]) => (Array.isArray(v) ? v.some(x => x?.trim()) : !!v?.trim())))
  if (!Object.keys(input).length) return { ko: {} }
  if (!CHATBOT.apiKey) return { ko: {}, error: 'Automatic translation is not configured (CHATBOT_API_KEY).' }

  let lastError = ''
  for (const model of models()) {
    try {
      const res = await fetch(`${CHATBOT.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${CHATBOT.apiKey}` },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: JSON.stringify(input) },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`)
      const text: string = data.choices?.[0]?.message?.content || ''
      const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
      const ko: Partial<Record<keyof T, string | string[]>> = {}
      for (const [k, v] of Object.entries(input)) {
        const t = parsed[k]
        if (Array.isArray(v) && Array.isArray(t)) ko[k as keyof T] = t.map(x => String(x ?? '').trim())
        else if (!Array.isArray(v) && typeof t === 'string' && t.trim()) ko[k as keyof T] = t.trim()
      }
      return { ko }
    } catch (e) {
      lastError = `${model}: ${e instanceof Error ? e.message : String(e)}`
    }
  }
  return { ko: {}, error: `Automatic translation failed (${lastError}).` }
}

type Val = string | string[] | null | undefined
const isBlank = (v: Val) => (Array.isArray(v) ? !v.some(x => x?.trim()) : !v?.trim())
const same = (a: Val, b: Val) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')

/**
 * Builds the Korean record to store on save. A Korean field is (re)translated when it is empty, or when
 * its English text changed while the Korean was left as it was (so it can't silently go stale).
 * Korean typed by an editor is kept. On failure the English stays the fallback and `warning` says why.
 */
export async function fillKorean<K extends string>(
  fields: readonly K[],
  en: Record<K, Val>,
  koIn: Partial<Record<K, Val>> | null | undefined,
  before?: { en: Record<K, Val>; ko: Partial<Record<K, Val>> | null } | null
): Promise<{ ko: Partial<Record<K, string | string[]>>; warning?: string }> {
  const ko: Partial<Record<K, string | string[]>> = {}
  const todo: Partial<Record<K, Val>> = {}
  for (const f of fields) {
    if (isBlank(en[f])) continue
    const given = koIn?.[f]
    const stale = !!before && !same(en[f], before.en[f]) && same(given, before.ko?.[f])
    if (isBlank(given) || stale) todo[f] = en[f]
    else ko[f] = Array.isArray(given) ? given.map(x => x.trim()) : (given as string).trim()
  }
  if (!Object.keys(todo).length) return { ko }
  const r = await translateToKorean(todo as Record<string, Val>)
  Object.assign(ko, r.ko)
  return { ko, warning: r.error }
}
