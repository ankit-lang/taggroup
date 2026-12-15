'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowLeft, CalendarClock, ExternalLink, Image as ImageIcon, Languages, Loader2 } from 'lucide-react'

import { createPublication, updatePublication } from '@/actions/publication.actions'
import { translateDraftToKorean } from '@/actions/translate.actions'
import type { PublicationKo } from '@/lib/publication-i18n'
import { ensureAuthCookie } from '@/lib/supabase/client'
import { blogStatus, formatIst, fromIstInputValue, toIstInputValue } from '@/lib/blog-schedule'
import { StatusBadge } from '@/components/admin/BlogEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const CATEGORIES = [
  'Direct Tax', 'Indirect Tax', 'International Tax', 'M&A', 'Startup Ecosystem', 'Regulatory Updates', 'Geopolitics', 'General',
]

export type EditablePublication = {
  id: string
  title: string
  slug: string
  content: string
  category: string | null
  image_url?: string | null
  pdf_url?: string | null
  meta_title?: string | null
  meta_description?: string | null
  meta_keywords?: string | null
  status: string
  published_at?: string | null
  ko?: PublicationKo | null
}

type SaveResult = {
  success: boolean
  error?: string
  warning?: string
  message?: string
  ko?: PublicationKo | null
  status?: string
  published_at?: string | null
}

async function uploadToCloudinary(file: File, kind: 'image' | 'raw') {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET
  if (!cloudName || !uploadPreset) throw new Error('Cloudinary env missing')
  const formData = new FormData()
  formData.append('file', file)
  formData.append('upload_preset', uploadPreset)
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${kind}/upload`, { method: 'POST', body: formData })
  const data = await res.json()
  if (!data.secure_url) throw new Error(data.error?.message || 'Upload failed')
  return data.secure_url as string
}

export function PublicationEditor({ initial }: { initial?: EditablePublication }) {
  const router = useRouter()
  const isEdit = !!initial
  const [saved, setSaved] = React.useState(initial)

  const [title, setTitle] = React.useState(initial?.title ?? '')
  const [category, setCategory] = React.useState(initial?.category || 'Direct Tax')
  const [content, setContent] = React.useState(initial?.content ?? '')
  const [imageUrl, setImageUrl] = React.useState(initial?.image_url ?? '')
  const [pdfUrl, setPdfUrl] = React.useState(initial?.pdf_url ?? '')
  const [metaTitle, setMetaTitle] = React.useState(initial?.meta_title ?? '')
  const [metaDescription, setMetaDescription] = React.useState(initial?.meta_description ?? '')
  const [metaKeywords, setMetaKeywords] = React.useState(initial?.meta_keywords ?? '')
  const [koTitle, setKoTitle] = React.useState(initial?.ko?.title ?? '')
  const [koContent, setKoContent] = React.useState(initial?.ko?.content ?? '')
  const [translating, setTranslating] = React.useState(false)

  async function translateNow() {
    setTranslating(true)
    const r = await translateDraftToKorean({ title, content })
    setTranslating(false)
    if (r.error) return toast.error(r.error)
    const ko = r.ko as PublicationKo
    if (ko.title) setKoTitle(ko.title)
    if (ko.content) setKoContent(ko.content)
    toast.success('Korean version filled in. Review it, then save.')
  }

  // Edit mode shows the existing date (saving keeps it); new publications default to "now".
  const [mode, setMode] = React.useState<'now' | 'schedule'>(initial?.published_at ? 'schedule' : 'now')
  const [scheduleAt, setScheduleAt] = React.useState(toIstInputValue(initial?.published_at))

  const [uploadingImage, setUploadingImage] = React.useState(false)
  const [uploadingPdf, setUploadingPdf] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const savedStatus = saved ? blogStatus(saved) : null
  const scheduledIso = mode === 'schedule' ? fromIstInputValue(scheduleAt) : null
  const isFuture = !!scheduledIso && new Date(scheduledIso) > new Date()

  const primaryLabel = mode === 'schedule' && isFuture
    ? (isEdit ? 'Save & schedule' : 'Schedule publication')
    : isEdit
      ? (savedStatus === 'published' ? 'Update publication' : 'Publish publication')
      : 'Publish publication'

  const onUpload = (kind: 'image' | 'raw') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const setBusy = kind === 'image' ? setUploadingImage : setUploadingPdf
    try {
      setBusy(true)
      const url = await uploadToCloudinary(file, kind)
      if (kind === 'image') setImageUrl(url)
      else setPdfUrl(url)
    } catch (err) {
      toast.error((err instanceof Error && err.message) || (kind === 'image' ? 'Image upload failed' : 'PDF upload failed'))
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  async function handleSubmit(intent: 'publish' | 'draft') {
    if (!title.trim() || !content.trim()) {
      setError('Title and content are required.')
      return
    }
    if (mode === 'schedule' && !scheduledIso) {
      setError('Pick a publishing date and time, or choose "Publish immediately".')
      return
    }

    setIsSubmitting(true)
    setError(null)

    const formData = new FormData()
    formData.append('title', title.trim())
    formData.append('category', category)
    formData.append('content', content)
    if (imageUrl) formData.append('image_url', imageUrl)
    if (pdfUrl) formData.append('pdf_url', pdfUrl)
    formData.append('meta_title', metaTitle)
    formData.append('meta_description', metaDescription)
    formData.append('meta_keywords', metaKeywords)
    formData.append('ko_title', koTitle)
    formData.append('ko_content', koContent)
    formData.append('intent', intent)
    formData.append('publish_mode', mode)
    if (mode === 'schedule') formData.append('published_at', scheduleAt)

    try {
      await ensureAuthCookie().catch(() => null)
      const res: SaveResult = isEdit ? await updatePublication(initial!.id, formData) : await createPublication(formData)

      if (!res.success) {
        setError(res.error || 'Failed to save publication')
        toast.error(res.error || 'Failed to save publication')
        return
      }
      if (res.warning) toast.warning(res.warning)
      if (res.ko) {
        setKoTitle(res.ko.title || '')
        setKoContent(res.ko.content || '')
      }
      const when = res.status === 'scheduled' ? ` Goes live ${formatIst(res.published_at, { withTime: true })}.` : ''
      toast.success((res.message || 'Publication saved.') + when)

      if (isEdit) {
        setSaved({ ...saved!, status: res.status === 'draft' ? 'draft' : 'published', published_at: res.published_at })
        if (res.published_at) {
          setMode('schedule')
          setScheduleAt(toIstInputValue(res.published_at))
        }
        router.refresh()
      } else {
        router.push('/admin/publications')
      }
    } catch {
      setError('An unexpected error occurred')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full max-w-3xl mx-auto p-8 text-slate-900 space-y-6">
      <div className="flex items-center gap-4 flex-wrap">
        <Button variant="outline" size="icon" asChild className="border-slate-200">
          <Link href="/admin/publications"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <h1 className="text-3xl font-bold text-slate-900">{isEdit ? 'Edit Publication' : 'New Publication'}</h1>
        {savedStatus && <StatusBadge status={savedStatus} />}
        {isEdit && savedStatus === 'published' && saved?.slug && (
          <Link href={`/publications/${saved.slug}`} target="_blank" className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:underline">
            View live <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {error && <div className="bg-destructive/10 text-destructive p-4 rounded-md">{error}</div>}

      <div className="space-y-2">
        <label className="text-sm font-medium">Title</label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Publication Title" />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Category</label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-10 px-3 rounded-md border border-slate-200 bg-white text-slate-900 text-sm">
          {[...new Set([...CATEGORIES, category])].map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Cover Image</label>
        <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 flex flex-col items-center justify-center bg-slate-50">
          {imageUrl ? (
            <div className="relative w-full max-w-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="Cover" className="w-full h-auto rounded-md shadow-sm border border-slate-200" />
              <Button type="button" variant="destructive" size="sm" className="absolute top-2 right-2" onClick={() => setImageUrl('')}>Remove</Button>
            </div>
          ) : (
            <>
              <ImageIcon className="h-10 w-10 text-muted-foreground mb-4" />
              <p className="text-sm text-muted-foreground mb-4">Upload a cover image via Cloudinary</p>
              <div className="relative">
                <Input type="file" accept="image/*" onChange={onUpload('image')} disabled={uploadingImage} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Button type="button" disabled={uploadingImage} variant="secondary">
                  {uploadingImage ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Uploading...</> : 'Select Image'}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Attachment (PDF)</label>
        <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 flex flex-col items-center justify-center bg-slate-50">
          {pdfUrl ? (
            <div className="relative w-full max-w-md bg-white p-4 rounded-md flex items-center justify-between border border-slate-200 shadow-sm">
              <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium truncate pr-4 text-blue-600 hover:underline">PDF Attached</a>
              <Button type="button" variant="destructive" size="sm" onClick={() => setPdfUrl('')}>Remove</Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground mb-4">Upload a PDF document via Cloudinary</p>
              <div className="relative">
                <Input type="file" accept="application/pdf" onChange={onUpload('raw')} disabled={uploadingPdf} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Button type="button" disabled={uploadingPdf} variant="secondary">
                  {uploadingPdf ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Uploading...</> : 'Select PDF'}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Content</label>
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write the publication content here..." className="min-h-[300px]" />
      </div>

      <details className="rounded-lg border border-slate-200 bg-slate-50/60" open={isEdit}>
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold flex flex-wrap items-center gap-2">
          <Languages className="h-4 w-4 text-amber-600" /> Korean version (한국어)
          <span className="font-normal text-xs text-slate-500">— empty fields are translated automatically when you save</span>
        </summary>
        <div className="px-4 pb-4 space-y-3">
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={translateNow} disabled={translating || !title.trim() || !content.trim()}>
              {translating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <Languages className="h-4 w-4 mr-1.5" />} Translate from English now
            </Button>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Title (Korean)</label>
            <Input value={koTitle} onChange={(e) => setKoTitle(e.target.value)} className="bg-white" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Content (Korean)</label>
            <Textarea value={koContent} onChange={(e) => setKoContent(e.target.value)} className="min-h-[220px] bg-white" />
          </div>
        </div>
      </details>

      <div className="space-y-6 pt-6 border-t border-slate-200">
        <h2 className="text-xl font-bold text-slate-900">SEO Meta Data</h2>
        <div className="space-y-2">
          <label className="text-sm font-medium">Meta Title</label>
          <Input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="SEO Title (defaults to publication title)" />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Meta Description</label>
          <Textarea value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} placeholder="Brief description for search engines" className="h-20" />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium">Meta Keywords</label>
          <Input value={metaKeywords} onChange={(e) => setMetaKeywords(e.target.value)} placeholder="budget, tax, finance (comma separated)" />
        </div>
      </div>

      {/* Publishing — same behaviour as blog posts */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-amber-600" />
          <h2 className="text-base font-semibold">Publishing</h2>
          <span className="text-xs text-slate-500">Times are India Standard Time (IST)</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${mode === 'now' ? 'border-amber-400 bg-amber-50' : 'border-slate-200'}`}>
            <input type="radio" name="publish_mode" checked={mode === 'now'} onChange={() => setMode('now')} className="mt-1 accent-amber-600" />
            <span>
              <span className="block text-sm font-semibold">Publish immediately</span>
              <span className="block text-xs text-slate-500">
                {isEdit && savedStatus === 'published' ? 'Keeps the current publication date.' : 'Goes live as soon as you save, dated now.'}
              </span>
            </span>
          </label>
          <label className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 ${mode === 'schedule' ? 'border-amber-400 bg-amber-50' : 'border-slate-200'}`}>
            <input type="radio" name="publish_mode" checked={mode === 'schedule'} onChange={() => setMode('schedule')} className="mt-1 accent-amber-600" />
            <span>
              <span className="block text-sm font-semibold">Set publication date</span>
              <span className="block text-xs text-slate-500">Future date → scheduled. Past date → live now, shown with that date.</span>
            </span>
          </label>
        </div>

        {mode === 'schedule' && (
          <div className="space-y-2">
            <input
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
              className="h-11 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {scheduledIso && (
              <p className={`text-xs ${isFuture ? 'text-sky-700' : 'text-emerald-700'}`}>
                {isFuture
                  ? `Scheduled: will appear on the website automatically on ${formatIst(scheduledIso, { withTime: true })}.`
                  : `Past date: will be live immediately and shown as published on ${formatIst(scheduledIso, { month: 'long' })}.`}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-4 pt-6 border-t border-slate-200">
        <Button onClick={() => handleSubmit('publish')} disabled={isSubmitting || translating || uploadingImage || uploadingPdf} className="px-8 bg-amber-500 hover:bg-amber-600 text-white shadow-sm">
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {primaryLabel}
        </Button>
        <Button onClick={() => handleSubmit('draft')} variant="outline" disabled={isSubmitting || translating || uploadingImage || uploadingPdf} className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50">
          {isEdit && savedStatus !== 'draft' ? 'Unpublish (move to draft)' : 'Save as draft'}
        </Button>
      </div>
    </div>
  )
}
