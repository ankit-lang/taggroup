'use client'

import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, Upload, FileText, Pencil, Trash2, Download, X, ImageIcon, Plus, Languages } from 'lucide-react'
import { createMeridianIssue, deleteMeridianIssue, getAdminMeridianIssues, updateMeridianIssue, type MeridianInput } from '@/actions/meridian.actions'
import { coverFromImagePdfUrl, fileSize, monthLabel, type MeridianIssue, type MeridianKo } from '@/lib/meridian'
import { translateDraftToKorean } from '@/actions/translate.actions'
import { uploadToCloudinary } from '@/lib/cloudinary-upload'

type Msg = { ok: boolean; text: string } | null

const emptyForm = (): MeridianInput => {
  const d = new Date()
  const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  return { issue_month: ym, title: `Tax & Regulatory — ${monthLabel(`${ym}-01`)}`, coverage: '', summary: '', highlights: ['', '', ''], status: 'published', ko: {} }
}

const label = 'block text-xs font-semibold text-slate-600 mb-1'
const box = 'w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500'

export default function MeridianAdmin({ initial, initialError }: { initial: MeridianIssue[]; initialError?: string }) {
  const [issues, setIssues] = React.useState(initial)
  const [msg, setMsg] = React.useState<Msg>(initialError ? { ok: false, text: initialError } : null)
  const [editing, setEditing] = React.useState<MeridianIssue | null>(null)
  const [open, setOpen] = React.useState(initial.length === 0)
  const [form, setForm] = React.useState<MeridianInput>(emptyForm)
  const [titleTouched, setTitleTouched] = React.useState(false)
  const [uploading, setUploading] = React.useState<'pdf' | 'cover' | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  const set = (patch: Partial<MeridianInput>) => setForm(f => ({ ...f, ...patch }))
  const setKo = (patch: Partial<MeridianKo>) => setForm(f => ({ ...f, ko: { ...(f.ko || {}), ...patch } }))
  const [translating, setTranslating] = React.useState(false)

  async function translateNow() {
    setTranslating(true)
    setMsg(null)
    const r = await translateDraftToKorean({ title: form.title, coverage: form.coverage || '', summary: form.summary || '', highlights: form.highlights || [] })
    setTranslating(false)
    if (r.error) return setMsg({ ok: false, text: r.error })
    setForm(f => ({ ...f, ko: { ...(f.ko || {}), ...(r.ko as MeridianKo) } }))
  }

  function startNew() {
    setEditing(null)
    setForm(emptyForm())
    setTitleTouched(false)
    setOpen(true)
    setMsg(null)
  }

  function startEdit(i: MeridianIssue) {
    setEditing(i)
    setForm({
      issue_month: i.issue_month.slice(0, 7),
      title: i.title,
      coverage: i.coverage || '',
      summary: i.summary || '',
      highlights: [...i.highlights, '', '', ''].slice(0, Math.max(3, i.highlights.length)),
      status: i.status,
      ko: { ...(i.ko || {}) },
    })
    setTitleTouched(true)
    setOpen(true)
    setMsg(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // The PDF is uploaded twice: as-is for downloads, and as an image so page 1 becomes the cover.
  async function onPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.type !== 'application/pdf') return setMsg({ ok: false, text: 'Choose a PDF file.' })
    if (file.size > 10 * 1024 * 1024) return setMsg({ ok: false, text: 'The PDF is over 10 MB, Cloudinary’s limit. Compress it and try again.' })
    setUploading('pdf')
    setMsg(null)
    try {
      const [raw, img] = await Promise.all([uploadToCloudinary(file, 'raw', 'meridian'), uploadToCloudinary(file, 'image', 'meridian/covers')])
      set({ pdf_url: raw.secure_url, pdf_bytes: raw.bytes, page_count: img.pages ?? null, cover_url: coverFromImagePdfUrl(img.secure_url) })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setUploading(null)
    }
  }

  async function onCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading('cover')
    try {
      const img = await uploadToCloudinary(file, 'image', 'meridian/covers')
      set({ cover_url: img.secure_url })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setUploading(null)
    }
  }

  async function reload() {
    const r = await getAdminMeridianIssues()
    setIssues(r.issues)
  }

  async function save() {
    setSaving(true)
    setMsg(null)
    const res = editing ? await updateMeridianIssue(editing.id, form) : await createMeridianIssue(form)
    setSaving(false)
    setMsg(res.success ? { ok: true, text: res.message } : { ok: false, text: res.error })
    if (res.success) {
      setOpen(false)
      setEditing(null)
      await reload()
    }
  }

  async function remove(i: MeridianIssue) {
    if (!confirm(`Delete “${i.title}”? The PDF is removed from the website and from Cloudinary.`)) return
    setBusyId(i.id)
    const res = await deleteMeridianIssue(i.id)
    setBusyId(null)
    setMsg(res.success ? { ok: true, text: res.message } : { ok: false, text: res.error })
    if (res.success) await reload()
  }

  const cover = form.cover_url ?? editing?.cover_url ?? null
  const pdf = form.pdf_url ?? editing?.pdf_url ?? null
  const canSave = !saving && !uploading && !translating && !!form.title.trim() && !!pdf
  const ko = form.ko || {}

  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Meridian — monthly newsletter</h1>
          <p className="text-sm text-slate-500 mt-1">
            Upload each month&apos;s PDF. The cover is taken from page 1 automatically. Issues appear on{' '}
            <a href="/publications" target="_blank" className="text-amber-600 hover:underline">Newsletters &amp; Publications</a>, where visitors can download single issues or a whole year.
          </p>
        </div>
        {!open && (
          <Button onClick={startNew} className="bg-amber-500 hover:bg-amber-600 text-white"><Plus className="h-4 w-4 mr-1.5" /> Add issue</Button>
        )}
      </div>

      {msg && (
        <div className={`p-3 rounded-md text-sm border ${msg.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>{msg.text}</div>
      )}

      {open && (
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-3 flex-row items-start justify-between">
            <div>
              <CardTitle className="text-base">{editing ? `Edit ${monthLabel(editing.issue_month)}` : 'New issue'}</CardTitle>
              <CardDescription>PDF up to 10 MB.</CardDescription>
            </div>
            <button onClick={() => { setOpen(false); setEditing(null) }} className="p-1 rounded text-slate-400 hover:bg-slate-100" title="Close"><X className="h-4 w-4" /></button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 lg:grid-cols-[180px_1fr] gap-6">
            <div className="space-y-2">
              <div className="aspect-[707/1000] rounded-md border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover ? <img src={cover} alt="Cover" className="w-full h-full object-cover" /> : <ImageIcon className="h-8 w-8 text-slate-300" />}
              </div>
              <label className="block">
                <span className="sr-only">Replace cover</span>
                <span className="relative inline-flex w-full justify-center text-xs px-2 py-1.5 rounded-md border border-slate-200 hover:border-amber-400 cursor-pointer">
                  {uploading === 'cover' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Use a different cover image'}
                  <input type="file" accept="image/*" onChange={onCover} disabled={!!uploading} className="absolute inset-0 opacity-0 cursor-pointer" />
                </span>
              </label>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
                <div>
                  <label className={label}>Issue month</label>
                  <input
                    type="month"
                    value={form.issue_month}
                    onChange={e => {
                      const ym = e.target.value
                      set({ issue_month: ym, ...(titleTouched || !ym ? {} : { title: `Tax & Regulatory — ${monthLabel(`${ym}-01`)}` }) })
                    }}
                    className={box}
                  />
                </div>
                <div>
                  <label className={label}>Title</label>
                  <Input value={form.title} onChange={e => { setTitleTouched(true); set({ title: e.target.value }) }} className="bg-white" />
                </div>
              </div>
              <div>
                <label className={label}>Period covered (optional)</label>
                <Input value={form.coverage} onChange={e => set({ coverage: e.target.value })} placeholder="1 – 30 November 2026" className="bg-white" />
              </div>
              <div>
                <label className={label}>Short summary (optional)</label>
                <textarea value={form.summary} onChange={e => set({ summary: e.target.value })} rows={3} className={box} data-lenis-prevent />
              </div>
              <div>
                <label className={label}>Highlights shown on the card (optional)</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {(form.highlights || []).map((h, i) => (
                    <Input key={i} value={h} onChange={e => set({ highlights: (form.highlights || []).map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Highlight ${i + 1}`} className="bg-white" />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-slate-300 p-3">
                <FileText className="h-5 w-5 text-slate-400" />
                <span className="text-sm flex-1 min-w-[160px]">
                  {uploading === 'pdf' ? 'Uploading PDF…' : pdf ? <a href={pdf} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">PDF attached{form.pdf_bytes ? ` · ${fileSize(form.pdf_bytes)}` : ''}{form.page_count ? ` · ${form.page_count} pages` : ''}</a> : <span className="text-slate-500">No PDF yet</span>}
                </span>
                <span className="relative inline-flex">
                  <Button type="button" variant="outline" size="sm" disabled={!!uploading}>
                    {uploading === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Upload className="h-4 w-4 mr-1.5" />}
                    {pdf ? 'Replace PDF' : 'Upload PDF'}
                  </Button>
                  <input type="file" accept="application/pdf" onChange={onPdf} disabled={!!uploading} className="absolute inset-0 opacity-0 cursor-pointer" />
                </span>
              </div>

              <details className="rounded-md border border-slate-200 bg-slate-50/60" open={!!editing}>
                <summary className="cursor-pointer select-none px-3 py-2 text-sm font-semibold flex items-center gap-2">
                  <Languages className="h-4 w-4 text-amber-600" /> Korean version (한국어)
                  <span className="font-normal text-xs text-slate-500">— empty fields are translated automatically when you save</span>
                </summary>
                <div className="p-3 pt-1 space-y-3">
                  <div className="flex justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={translateNow} disabled={translating || !form.title.trim()}>
                      {translating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Languages className="h-4 w-4 mr-1.5" />} Translate from English now
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div><label className={label}>Title (Korean)</label><Input value={ko.title || ''} onChange={e => setKo({ title: e.target.value })} className="bg-white" /></div>
                    <div><label className={label}>Period covered (Korean)</label><Input value={ko.coverage || ''} onChange={e => setKo({ coverage: e.target.value })} className="bg-white" /></div>
                  </div>
                  <div><label className={label}>Summary (Korean)</label><textarea value={ko.summary || ''} onChange={e => setKo({ summary: e.target.value })} rows={3} className={box} data-lenis-prevent /></div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {(form.highlights || []).map((_, i) => (
                      <Input key={i} value={ko.highlights?.[i] || ''} onChange={e => { const h = [...(ko.highlights || [])]; h[i] = e.target.value; setKo({ highlights: h }) }} placeholder={`Highlight ${i + 1} (Korean)`} className="bg-white" />
                    ))}
                  </div>
                </div>
              </details>

              <div className="flex flex-wrap items-center gap-3">
                <select value={form.status} onChange={e => set({ status: e.target.value as MeridianInput['status'] })} className="h-9 rounded-md border border-slate-200 px-2 bg-white text-sm">
                  <option value="published">Published (visible on the website)</option>
                  <option value="draft">Draft (hidden)</option>
                </select>
                <Button onClick={save} disabled={!canSave} className="bg-amber-500 hover:bg-amber-600 text-white">
                  {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />} {saving ? 'Saving and translating…' : editing ? 'Save changes' : 'Add issue'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {issues.map(i => (
          <div key={i.id} className="bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm flex flex-col">
            <div className="aspect-[707/1000] bg-slate-100 relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.cover_url && <img src={i.cover_url} alt={i.title} className="w-full h-full object-cover" loading="lazy" />}
              {i.status === 'draft' && <span className="absolute top-2 left-2 text-[10px] uppercase font-semibold bg-slate-900/80 text-white px-2 py-0.5 rounded">Draft</span>}
            </div>
            <div className="p-3 flex-1 flex flex-col gap-1">
              <span className="text-xs font-semibold text-amber-700">{monthLabel(i.issue_month)}</span>
              <span className="text-sm leading-snug">{i.title}</span>
              <span className="text-xs text-slate-500">{[fileSize(i.pdf_bytes), i.page_count && `${i.page_count} pages`].filter(Boolean).join(' · ')}</span>
              <span className={`text-[11px] ${i.ko?.title ? 'text-emerald-700' : 'text-slate-400'}`}>{i.ko?.title ? '한국어 ✓' : 'No Korean yet'}</span>
              <div className="mt-auto pt-2 flex gap-1">
                <a href={i.pdf_url} target="_blank" rel="noreferrer" title="Open PDF" className="p-1.5 rounded text-slate-500 hover:bg-slate-100"><Download className="h-4 w-4" /></a>
                <button onClick={() => startEdit(i)} title="Edit" className="p-1.5 rounded text-slate-500 hover:bg-amber-50 hover:text-amber-700"><Pencil className="h-4 w-4" /></button>
                <button onClick={() => remove(i)} disabled={busyId === i.id} title="Delete" className="p-1.5 rounded text-slate-500 hover:bg-rose-50 hover:text-rose-600 ml-auto">
                  {busyId === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
        ))}
        {issues.length === 0 && !initialError && <p className="text-sm text-slate-500 col-span-full">No issues yet.</p>}
      </div>
    </div>
  )
}
