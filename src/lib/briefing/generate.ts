import { parseLlmBriefing } from './llm-format'
import { EDITIONS, type Briefing, type EditionKey } from './schema'

/**
 * Writes a weekly edition with Gemini + live Google Search, following the
 * client's master prompt (TAG Newsletter Recovery Kit), adapted for the
 * website: no mailbox research, JSON output, duplicates checked against our DB.
 */

const API = 'https://generativelanguage.googleapis.com/v1beta/models'

function models() {
  const main = process.env.BRIEFING_MODEL || 'gemini-flash-latest'
  const fallbacks = (process.env.BRIEFING_FALLBACK_MODELS || 'gemini-3.5-flash,gemini-flash-lite-latest').split(',').map(s => s.trim()).filter(Boolean)
  return [...new Set([main, ...fallbacks])]
}

function apiKey() {
  const key = process.env.BRIEFING_API_KEY || process.env.GEMINI_API_KEY || process.env.CHATBOT_API_KEY
  if (!key) throw new Error('No Gemini API key: set BRIEFING_API_KEY (or CHATBOT_API_KEY).')
  return key
}

const SCOPE: Record<EditionKey, string> = {
  tax_finance: `EDITION: Tuesday — "Tax and Finance".
Cover tax, tax judgments, treasury, finance operations, accounting, and regulatory/compliance developments, including MCA, FEMA, RBI and SEBI rules. Do NOT include standalone M&A, IPO, investment, startup fundraising or growth stories.

TAX RESEARCH FIRST (mandatory): begin with separate, detailed searches for (a) Income Tax, (b) GST and indirect tax, and (c) important tax judgments, before selecting other finance and compliance stories. Search the previous 24 hours first and expand progressively up to seven days.
- Search official sources directly: CBDT, Income Tax Department, Income Tax e-filing portal, CBIC, GST portal, GST Council, PIB, Supreme Court, High Courts, ITAT, CESTAT, GSTAT and GST appellate/advance-ruling authorities.
- Use TaxSutra, TaxGuru, CA Sansaar, ClearTax, TIOL, ICAI, Big Four alerts and credible tax-law firm publications only as discovery leads; verify the underlying notification, circular, order, judgment, press release or portal advisory.
- Scan for: enacted amendments; notifications and circulars; portal advisories and procedural changes; significant judgments and rulings; consultations and formally announced upcoming changes; statutory or procedural deadlines falling within the next five calendar days (state exact due date, affected taxpayers, consequence of delay and any notified extension; no routine monthly reminders).
- Lead with the available substantive Income Tax and/or GST items, aiming for at least four. If fewer qualify, keep the tax-first order and add eligible finance and compliance stories without misclassifying them as tax.

SECTIONS, in this order (omit empty ones):
1. "Tax & Regulatory" — subsections (use exactly): "Income Tax", "GST & Indirect Tax", "Tax Judgments"; international tax, transfer pricing and material tax deadlines go in the closest subsection.
2. "Finance & Compliance" — accounting, treasury, banking and capital-markets regulation, FEMA and MCA (subsection may be null).`,

  capital_growth: `EDITION: Friday — "Capital & Growth".
Cover M&A, joint ventures, capital markets and IPO transactions, private equity, venture capital, startup funding and material commercial expansion. Do NOT include tax (Income Tax, GST, transfer pricing), tax judgments or deadlines, or regulatory/compliance updates (MCA, RBI, SEBI or FEMA rules or circulars). A company-specific deal or IPO milestone belongs here if its focus is the commercial transaction rather than regulation.
Start research with transaction filings, stock-exchange disclosures, company and investor announcements, and credible capital-markets and funding reporting (Reuters, Economic Times, Mint, Business Standard, Moneycontrol, VCCircle, Entrackr, Inc42).
Focus on deal terms, stage, funding, commercial implications and specific action points for founders, boards and investors.

SECTIONS, in this order (omit empty ones; subsection null):
1. "M&A, Transactions & Investment"
2. "Capital Markets & IPOs"
3. "Startups, Funding & Growth"`,
}

function buildPrompt(edition: EditionKey, date: string, ref: string, exclude: string[]) {
  const ed = EDITIONS[edition]
  const recent = exclude.length
    ? `ALREADY COVERED in TAG briefings during the last 15 days — strictly EXCLUDE these developments unless there is a genuinely material incremental development (final notification replacing a draft, binding judgment, changed deadline/rate, completed transaction, fresh approval, new enforcement action); if revisiting, explain only what changed:\n${exclude.map(t => `- ${t}`).join('\n')}`
    : 'No earlier TAG briefings are on record for the last 15 days.'

  return `You are the senior editor of TAG Advisors (taggroup.in), an Indian tax, regulatory and transaction advisory firm. Prepare the "${ed.subject}" client briefing dated ${date} (India Standard Time), reference ${ref}. Today is ${date}.

${SCOPE[edition]}

RESEARCH RULES
- Use Google Search. Cover the full rolling seven days before ${date}, prioritising timely and material developments.
- Independently verify every selected development through the underlying official notification, circular, judgment, regulator release, company announcement or another reliable primary source. Use Reuters or another highly credible publication for business, transactions and markets.
- Verify dates, amounts, statutory provisions, notification/circular numbers, assessment years, forum, judgment status and source links. Never invent a case name, number, amount or URL. If you cannot verify a fact, leave the story out.
- Clearly distinguish binding law, a court/tribunal ruling, a draft or consultation, a reported proposal and commentary. Never present a discussion or anticipated change as enacted law.
- Do not copy newsletter language or reproduce proprietary analysis. Write original TAG analysis.
- Exclude promotional commentary, generic explainers, minor market noise and weak items with no practical client consequence.
- Aim for 10 distinct, substantive, verified, non-duplicative stories (10–12 where materiality permits). This is a target: if fewer qualify, return fewer. Never pad, recycle or use out-of-scope material to fill.

${recent}

STORY FORMAT (each item)
- "category": short practice-area label, e.g. "Reassessment", "GST Input Tax Credit", "Private Equity".
- "title": clear headline, max ~12 words.
- "body": one direct factual paragraph — what happened, with dates, figures, status and scope (case names, notification numbers, deal values).
- "action_point": ONE concise paragraph combining the commercial or practical implication with a specific next step for the affected audience.
- "why_it_matters": null (do not use).
- "source_label": discreet link text naming the primary source, e.g. "CBIC Notification No. 08/2026–Central Tax", "Delhi High Court judgment", "Company filing on BSE".
- "source_url": the full direct URL of that primary source as found in search results (official site, court/tribunal site, gazette, exchange filing, Reuters). Must be a real page you saw — never a guessed or constructed URL. Use null if you do not have the exact URL.
Do not use the phrases "Latest development", "Background", "Client Intelligence Note", "TAG Opportunity Radar" or "TAG Perspective".

OTHER FIELDS
- "executive_summary": up to four one-sentence points, strongest items first, only in-scope developments.
- "topics": 3–5 short practice-area labels for the date line.
- "key_considerations": a short closing "Key Business Considerations" paragraph ONLY if it adds value beyond the action points; otherwise "".

OUTPUT FORMAT (mandatory): return ONLY one JSON object inside a single \`\`\`json code block, no other text:
{
  "edition": "${edition}",
  "date": "${date}",
  "ref": "${ref}",
  "topics": ["..."],
  "executive_summary": ["..."],
  "items": [
    { "section": "...", "subsection": "..." or null, "category": "...", "title": "...", "body": "...", "why_it_matters": null, "action_point": "...", "source_label": "...", "source_url": "https://..." or null }
  ],
  "key_considerations": ""
}
Items must be listed in display order, grouped by section in the order given above. If no eligible story exists at all, return "items": [].`
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  error?: { code?: number; message?: string; status?: string }
}

async function callGemini(model: string, prompt: string) {
  const res = await fetch(`${API}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey() },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 32768 },
    }),
    signal: AbortSignal.timeout(240_000),
  })
  const data = (await res.json().catch(() => ({}))) as GeminiResponse
  if (!res.ok || data.error) throw new Error(`${model}: ${data.error?.message || `HTTP ${res.status}`}`)
  const text = (data.candidates?.[0]?.content?.parts || [])
    .filter(p => !p.thought && p.text)
    .map(p => p.text)
    .join('')
  if (!text.trim()) throw new Error(`${model}: empty reply (${data.candidates?.[0]?.finishReason || 'no candidates'})`)
  return text
}

/** Drops links that are dead, made up or temporary search redirects (story stays, link text shown plain). */
async function checkSources(b: Briefing) {
  const removed: string[] = []
  await Promise.all(
    b.items.map(async item => {
      const url = item.source_url
      if (!url) return
      let bad = !/^https?:\/\//i.test(url) || /vertexaisearch\.cloud\.google\.com|google\.com\/search/i.test(url)
      if (!bad) {
        try {
          const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            headers: { 'user-agent': 'Mozilla/5.0 (compatible; TAGBriefingLinkCheck/1.0)' },
            signal: AbortSignal.timeout(10_000),
          })
          // 404/410 = page doesn't exist. Other errors (403 bot-blocks, 5xx) are kept: many official sites block robots.
          bad = res.status === 404 || res.status === 410
          res.body?.cancel().catch(() => {})
        } catch (e) {
          // DNS failure = invented domain. Timeouts on slow government sites are kept.
          bad = /ENOTFOUND|EAI_AGAIN|getaddrinfo|Invalid URL/i.test(String((e as { cause?: unknown })?.cause ?? e))
        }
      }
      if (bad) {
        removed.push(`${item.title} — ${url}`)
        item.source_url = null
      }
    })
  )
  return removed
}

const OFF_SCOPE: Record<EditionKey, RegExp> = {
  tax_finance: /^(m&a|capital markets & ipos|startups)/i,
  capital_growth: /tax|gst|regulat|compliance/i,
}

export type GeneratedEdition = { briefing: Briefing; model: string; removedLinks: string[]; droppedOffScope: string[] }

export async function generateEdition(edition: EditionKey, opts: { date: string; ref: string; exclude: string[] }): Promise<GeneratedEdition> {
  const prompt = buildPrompt(edition, opts.date, opts.ref, opts.exclude)
  const errors: string[] = []

  for (const model of models()) {
    let raw: string
    try {
      raw = await callGemini(model, prompt)
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
      continue
    }
    const parsed = parseLlmBriefing(raw)
    if (!parsed.ok) {
      errors.push(`${model}: ${parsed.error}`)
      continue
    }
    const b = parsed.briefing
    // The server decides these, not the model.
    b.edition = edition
    b.date = opts.date
    b.ref = opts.ref
    b.executive_summary = b.executive_summary.slice(0, 4)
    for (const it of b.items) it.why_it_matters = null

    const droppedOffScope = b.items.filter(it => OFF_SCOPE[edition].test(`${it.section}`)).map(it => `${it.section}: ${it.title}`)
    b.items = b.items.filter(it => !OFF_SCOPE[edition].test(`${it.section}`))

    const removedLinks = await checkSources(b)
    return { briefing: b, model, removedLinks, droppedOffScope }
  }
  throw new Error(`Could not generate the ${EDITIONS[edition].subject} edition.\n${errors.join('\n')}`)
}
