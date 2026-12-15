'use client'

import * as React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, Plus, Pencil, Trash2, X, ImagePlus, Star, ExternalLink, Languages } from 'lucide-react'
import { createMediaItem, deleteMediaItem, getAdminMediaItems, updateMediaItem, type MediaInput } from '@/actions/media.actions'
import { MEDIA_KINDS, MEDIA_KIND_KEYS, mediaMonth, type MediaItem, type MediaKind, type MediaKo } from '@/lib/media'
import { translateDraftToKorean } from '@/actions/translate.actions'
import { uploadToCloudinary } from '@/lib/cloudinary-upload'

type Msg = { ok: boolean; text: string } | null

const today = () => new Date().toISOString().slice(0, 10)
const emptyForm = (): MediaInput => ({
  kind: 'speaking', title: '', event_date: today(), outlet: '', people: '', summary: '', link_url: '', link_label: '', photos: [], featured: false, status: 'published', ko: {},
})
const DEFAULT_LABEL: Record<MediaKind, string> = { press: 'Read the article', speaking: 'View on LinkedIn', article: 'Read the article', recognition: 'Learn more' }
const OUTLET_LABEL: Record<MediaKind, string> = { press: 'Publication / outlet', speaking: 'Event and host', article: 'Published in', recognition: 'Awarded by' }
const PEOPLE_LABEL: Record<MediaKind, string> = { press: 'Quoted / featured', speaking: 'Speaker(s) and role', article: 'Author(s)', recognition: 'Recipient(s)' }

const label = 'block text-xs font-semibold text-slate-600 mb-1'
const box = 'w-full text-sm border border-slate-200 rounded-md px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500'

export default function MediaAdmin({ initial, initialError }: { initial: MediaItem[]; initialError?: string }) {
  const [items, setItems] = React.useState(initial)
  const [msg, setMsg] = React.useState<Msg>(initialError ? { ok: false, text: initialError } : null)
  const [editing, setEditing] = React.useState<MediaItem | null>(null)
  const [open, setOpen] = React.useState(false)
  const [form, setForm] = React.useState<MediaInput>(emptyForm)
  const [uploading, setUploading] = React.useState(0)
  const [saving, setSaving] = React.useState(false)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState<'all' | MediaKind>('all')

  const set = (patch: Partial<MediaInput>) => setForm(f => ({ ...f, ...patch }))
  const setKo = (patch: Partial<MediaKo>) => setForm(f => ({ ...f, ko: { ...(f.ko || {}), ...patch } }))
  const [translating, setTranslating] = React.useState(false)
  const ko = form.ko || {}

  async function translateNow() {
    setTranslating(true)
    setMsg(null)
    const r = await translateDraftToKorean({
      title: form.title, outlet: form.outlet || '', people: form.people || '', summary: form.summary || '',
      link_label: form.link_url ? form.link_label || DEFAULT_LABEL[form.kind] : '',
    })
    setTranslating(false)
    if (r.error) return setMsg({ ok: false, text: r.error })
    setForm(f => ({ ...f, ko: { ...(f.ko || {}), ...(r.ko as MediaKo) } }))
  }

  function startNew() {
    setEditing(null)
    setForm(emptyForm())
    setOpen(true)
    setMsg(null)
  }
  function startEdit(i: MediaItem) {
    setEditing(i)
    const { id: _id, created_at: _c, ...rest } = i
    void _id; void _c
    setForm({ ...rest, outlet: rest.outlet || '', people: rest.people || '', summary: rest.summary || '', link_url: rest.link_url || '', link_label: rest.link_label || '', ko: { ...(rest.ko || {}) } })
    setOpen(true)
    setMsg(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function onPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    setUploading(files.length)
    const urls: string[] = []
    for (const f of files) {
      try {
        urls.push((await uploadToCloudinary(f, 'image', 'media')).secure_url)
      } catch (err) {
        setMsg({ ok: false, text: `${f.name}: ${err instanceof Error ? err.message : String(err)}` })
      }
      setUploading(n => n - 1)
    }
    setForm(fm => ({ ...fm, photos: [...fm.photos, ...urls].slice(0, 12) }))
  }

  async function reload() {
    setItems((await getAdminMediaItems()).items)
  }

  async function save() {
    setSaving(true)
    setMsg(null)
    const payload = { ...form, link_label: form.link_url ? form.link_label || DEFAULT_LABEL[form.kind] : '' }
    const res = editing ? await updateMediaItem(editing.id, payload) : await createMediaItem(payload)
    setSaving(false)
    setMsg(res.success ? { ok: true, text: res.message } : { ok: false, text: res.error })
    if (res.success) {
      setOpen(false)
      setEditing(null)
      await reload()
    }
  }

  async function remove(i: MediaItem) {
    if (!confirm(`Delete “${i.title}”? Its uploaded photos are deleted too.`)) return
    setBusyId(i.id)
    const res = await deleteMediaItem(i.id)
    setBusyId(null)
    setMsg(res.success ? { ok: true, text: res.message } : { ok: false, text: res.error })
    if (res.success) await reload()
  }

  const visible = items.filter(i => filter === 'all' || i.kind === filter)

  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Media</h1>
          <p className="text-sm text-slate-500 mt-1">
            Press coverage, speaking engagements, articles and recognition shown on the{' '}
            <a href="/media" target="_blank" className="text-amber-600 hover:underline">Media page</a>.
          </p>
        </div>
        {!open && <Button onClick={startNew} className="bg-amber-500 hover:bg-amber-600 text-white"><Plus className="h-4 w-4 mr-1.5" /> Add media item</Button>}
      </div>

      {msg && <div className={`p-3 rounded-md text-sm border ${msg.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>{msg.text}</div>}

      {open && (
        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-3 flex-row items-center justify-between">
            <CardTitle className="text-base">{editing ? 'Edit media item' : 'New media item'}</CardTitle>
            <button onClick={() => { setOpen(false); setEditing(null) }} className="p-1 rounded text-slate-400 hover:bg-slate-100" title="Close"><X className="h-4 w-4" /></button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[200px_170px_1fr] gap-3">
              <div>
                <label className={label}>Type</label>
                <select value={form.kind} onChange={e => set({ kind: e.target.value as MediaKind })} className={box}>
                  {MEDIA_KIND_KEYS.map(k => <option key={k} value={k}>{MEDIA_KINDS[k].label}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>Date</label>
                <input type="date" value={form.event_date} onChange={e => set({ event_date: e.target.value })} className={box} />
              </div>
              <div>
                <label className={label}>Title</label>
                <Input value={form.title} onChange={e => set({ title: e.target.value })} className="bg-white" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={label}>{OUTLET_LABEL[form.kind]}</label>
                <Input value={form.outlet || ''} onChange={e => set({ outlet: e.target.value })} className="bg-white" />
              </div>
              <div>
                <label className={label}>{PEOPLE_LABEL[form.kind]}</label>
                <Input value={form.people || ''} onChange={e => set({ people: e.target.value })} className="bg-white" />
              </div>
            </div>
            <div>
              <label className={label}>Summary</label>
              <textarea value={form.summary || ''} onChange={e => set({ summary: e.target.value })} rows={4} className={box} data-lenis-prevent />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_220px] gap-3">
              <div>
                <label className={label}>Link (optional)</label>
                <Input value={form.link_url || ''} onChange={e => set({ link_url: e.target.value })} placeholder="https://… or /insights/…" className="bg-white" />
              </div>
              <div>
                <label className={label}>Link text</label>
                <Input value={form.link_label || ''} onChange={e => set({ link_label: e.target.value })} placeholder={DEFAULT_LABEL[form.kind]} className="bg-white" />
              </div>
            </div>

            <div>
              <label className={label}>Photos (up to 12)</label>
              <div className="flex flex-wrap gap-2">
                {form.photos.map((p, i) => (
                  <div key={p} className="relative w-24 h-24 rounded-md overflow-hidden border border-slate-200 group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt="" className="w-full h-full object-cover" />
                    {i === 0 && <span className="absolute bottom-0 inset-x-0 text-[10px] text-center bg-black/60 text-white">Main photo</span>}
                    <button onClick={() => set({ photos: form.photos.filter(x => x !== p) })} title="Remove" className="absolute top-1 right-1 p-0.5 rounded-full bg-white/90 text-rose-600 opacity-0 group-hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
                    {i > 0 && (
                      <button onClick={() => set({ photos: [p, ...form.photos.filter(x => x !== p)] })} title="Make main photo" className="absolute top-1 left-1 p-0.5 rounded-full bg-white/90 text-amber-600 opacity-0 group-hover:opacity-100"><Star className="h-3.5 w-3.5" /></button>
                    )}
                  </div>
                ))}
                {form.photos.length < 12 && (
                  <label className="relative w-24 h-24 rounded-md border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-xs text-slate-500 hover:border-amber-400 cursor-pointer">
                    {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                    <span className="mt-1">{uploading ? `${uploading} left` : 'Add photos'}</span>
                    <input type="file" accept="image/*" multiple onChange={onPhotos} disabled={!!uploading} className="absolute inset-0 opacity-0 cursor-pointer" />
                  </label>
                )}
              </div>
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
                <div><label className={label}>Title (Korean)</label><Input value={ko.title || ''} onChange={e => setKo({ title: e.target.value })} className="bg-white" /></div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div><label className={label}>{OUTLET_LABEL[form.kind]} (Korean)</label><Input value={ko.outlet || ''} onChange={e => setKo({ outlet: e.target.value })} className="bg-white" /></div>
                  <div><label className={label}>{PEOPLE_LABEL[form.kind]} (Korean)</label><Input value={ko.people || ''} onChange={e => setKo({ people: e.target.value })} className="bg-white" /></div>
                </div>
                <div><label className={label}>Summary (Korean)</label><textarea value={ko.summary || ''} onChange={e => setKo({ summary: e.target.value })} rows={4} className={box} data-lenis-prevent /></div>
                {form.link_url && <div className="md:w-1/2"><label className={label}>Link text (Korean)</label><Input value={ko.link_label || ''} onChange={e => setKo({ link_label: e.target.value })} className="bg-white" /></div>}
              </div>
            </details>

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.featured} onChange={e => set({ featured: e.target.checked })} /> Feature at the top of the Media page</label>
              <select value={form.status} onChange={e => set({ status: e.target.value as MediaInput['status'] })} className="h-9 rounded-md border border-slate-200 px-2 bg-white text-sm">
                <option value="published">Published</option>
                <option value="draft">Draft (hidden)</option>
              </select>
              <Button onClick={save} disabled={saving || translating || !!uploading || !form.title.trim()} className="bg-amber-500 hover:bg-amber-600 text-white ml-auto">
                {saving && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />} {saving ? 'Saving and translating…' : editing ? 'Save changes' : 'Add item'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {(['all', ...MEDIA_KIND_KEYS] as const).map(k => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 rounded-full text-sm border ${filter === k ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-amber-400'}`}>
            {k === 'all' ? `All (${items.length})` : `${MEDIA_KINDS[k].short} (${items.filter(i => i.kind === k).length})`}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {visible.map(i => (
          <div key={i.id} className="bg-white border border-slate-200 rounded-lg p-3 flex gap-4 items-start shadow-sm">
            <div className="w-24 h-20 rounded-md bg-slate-100 overflow-hidden shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.photos[0] && <img src={i.photos[0]} alt="" className="w-full h-full object-cover" loading="lazy" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-amber-700">{MEDIA_KINDS[i.kind].short}</span>
                <span className="text-slate-500">{mediaMonth(i.event_date)}</span>
                {i.featured && <span className="px-1.5 rounded bg-amber-100 text-amber-800">Featured</span>}
                {i.status === 'draft' && <span className="px-1.5 rounded bg-slate-200 text-slate-700">Draft</span>}
                <span className={i.ko?.title ? 'text-emerald-700' : 'text-slate-400'}>{i.ko?.title ? '한국어 ✓' : 'No Korean yet'}</span>
              </div>
              <p className="font-medium leading-snug mt-0.5">{i.title}</p>
              {i.outlet && <p className="text-sm text-slate-500 truncate">{i.outlet}</p>}
            </div>
            <div className="flex gap-1 shrink-0">
              {i.link_url && <a href={i.link_url} target="_blank" rel="noreferrer" title="Open link" className="p-1.5 rounded text-slate-500 hover:bg-slate-100"><ExternalLink className="h-4 w-4" /></a>}
              <button onClick={() => startEdit(i)} title="Edit" className="p-1.5 rounded text-slate-500 hover:bg-amber-50 hover:text-amber-700"><Pencil className="h-4 w-4" /></button>
              <button onClick={() => remove(i)} disabled={busyId === i.id} title="Delete" className="p-1.5 rounded text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                {busyId === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </button>
            </div>
          </div>
        ))}
        {visible.length === 0 && !initialError && <p className="text-sm text-slate-500">Nothing here yet.</p>}
      </div>
    </div>
  )
}
