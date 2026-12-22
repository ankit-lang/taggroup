'use client'

import * as React from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { RichTextEditor } from '@/components/admin/RichTextEditor'
import { deleteIssue, dispatchNewsletter, getIssues, sendTestArchivedIssue, sendTestNewsletter, type IssueRow } from '@/actions/newsletter.actions'
import { getListsOverview, type ListSummary } from '@/actions/subscriber.actions'
import { NEWSLETTERS, type NewsletterKey } from '@/lib/newsletters'
import { Loader2, Send, Image as ImageIcon, Users, Archive, Download, FileText, Printer, Trash2 } from 'lucide-react'

export default function AdminNewsletter() {
  const [subject, setSubject] = React.useState('')
  const [content, setContent] = React.useState('')
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [isSendingTest, setIsSendingTest] = React.useState(false)
  const [testEmail, setTestEmail] = React.useState('')
  const [result, setResult] = React.useState<{ success?: boolean, error?: string, message?: string } | null>(null)
  const [imageUrl, setImageUrl] = React.useState('')
  const [uploadingImage, setUploadingImage] = React.useState(false)
  const [lists, setLists] = React.useState<ListSummary[] | null>(null)
  const [list, setList] = React.useState<NewsletterKey | ''>('')
  const [issues, setIssues] = React.useState<IssueRow[] | null>(null)
  const [issuesError, setIssuesError] = React.useState('')

  const load = React.useCallback(() => {
    Promise.all([getListsOverview(), getIssues()]).then(([overview, archive]) => {
      setLists(overview.lists)
      setIssues(archive.issues)
      setIssuesError(archive.error || overview.error || '')
    })
  }, [])
  React.useEffect(load, [load])

  const recipients = list ? lists?.find(l => l.key === list)?.active ?? 0 : 0

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      setUploadingImage(true)
      const formData = new FormData()
      formData.append('file', file)
      
      const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
      const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET

      if (!cloudName || !uploadPreset) {
        throw new Error('Cloudinary environment variables are missing.')
      }

      formData.append('upload_preset', uploadPreset)

      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: formData
      })

      const data = await res.json()
      if (data.secure_url) {
        setImageUrl(data.secure_url)
      } else {
        throw new Error(data.error?.message || 'Failed to upload image')
      }
    } catch (err: any) {
      console.error(err)
      alert(err.message || 'Image upload failed')
    } finally {
      setUploadingImage(false)
    }
  }

  async function handleDispatch(e: React.FormEvent) {
    e.preventDefault()
    setIsSubmitting(true)
    setResult(null)

    const formData = new FormData()
    formData.append('subject', subject)
    formData.append('content', content)
    if (imageUrl) formData.append('image_url', imageUrl)
    formData.append('newsletter', list)

    const res = await dispatchNewsletter(formData)
    setResult(res)
    setIsSubmitting(false)

    if (res.success) {
      setSubject('')
      setContent('')
      setImageUrl('')
      load()
    }
  }

  async function handleSendTest() {
    setIsSendingTest(true)
    setResult(null)
    const formData = new FormData()
    formData.append('to', testEmail)
    formData.append('subject', subject)
    formData.append('content', content)
    if (imageUrl) formData.append('image_url', imageUrl)
    if (list) formData.append('newsletter', list)
    const res = await sendTestNewsletter(formData)
    setResult(res)
    setIsSendingTest(false)
  }

  return (
    <div className="space-y-6 max-w-5xl text-slate-900">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Newsletter Dispatch</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Composer */}
        <div className="md:col-span-2">
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl text-slate-900">Draft New Campaign</CardTitle>
              <CardDescription className="text-slate-500">Compose an issue and send it to one newsletter&apos;s subscribers. Every sent issue is saved in the archive below.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleDispatch} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">Subject Line</label>
                  <Input 
                    value={subject} 
                    onChange={e => setSubject(e.target.value)} 
                    placeholder="e.g. Q3 Financial Insights from TAG Advisors" 
                    required
                    className="bg-white border-slate-200 text-slate-900 shadow-sm focus-visible:ring-amber-500"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">Header Image</label>
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 flex flex-col items-center justify-center bg-slate-50 transition-colors hover:bg-slate-100">
                    {imageUrl ? (
                      <div className="relative w-full max-w-md shadow-sm border border-slate-200 rounded-md overflow-hidden bg-white">
                        <img src={imageUrl} alt="Header" className="w-full h-auto" />
                        <Button 
                          type="button" 
                          variant="destructive" 
                          size="sm" 
                          className="absolute top-2 right-2 shadow-sm"
                          onClick={() => setImageUrl('')}
                        >
                          Remove
                        </Button>
                      </div>
                    ) : (
                      <>
                        <ImageIcon className="h-10 w-10 text-slate-400 mb-4" />
                        <p className="text-sm text-slate-500 mb-4 font-medium">Upload a header image via Cloudinary</p>
                        <div className="relative">
                          <Input 
                            type="file" 
                            accept="image/*" 
                            onChange={handleImageUpload} 
                            disabled={uploadingImage}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                          <Button type="button" disabled={uploadingImage} variant="outline" className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm">
                            {uploadingImage ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Uploading...</> : 'Select Image'}
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">Newsletter</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(lists ?? []).map(l => (
                      <button
                        key={l.key}
                        type="button"
                        onClick={() => setList(l.key)}
                        className={`text-left rounded-lg border px-3 py-2.5 ${list === l.key ? 'bg-amber-50 border-amber-400' : 'bg-white border-slate-200 hover:border-amber-300'}`}
                      >
                        <span className="block text-sm font-semibold">{l.name}</span>
                        <span className="block text-xs text-slate-500">{l.day} · {l.active} active subscriber(s)</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500">
                    {list ? <>Sends only to the <strong>{recipients}</strong> active subscriber(s) of <strong>{NEWSLETTERS[list].name}</strong>.</> : 'Choose the newsletter this issue belongs to.'}{' '}
                    <a href="/admin/subscribers" className="text-amber-600 hover:underline">Manage subscribers →</a>
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold text-slate-700">Email Content</label>
                  <RichTextEditor content={content} onChange={setContent} />
                </div>

                {result && (
                  <div className={`p-4 rounded-md text-sm border shadow-sm ${result.success ? 'bg-green-50 border-green-200 text-green-700' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>
                    {result.success ? result.message : result.error}
                  </div>
                )}

                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <Input
                      type="email"
                      value={testEmail}
                      onChange={e => setTestEmail(e.target.value)}
                      placeholder="Test e-mail (e.g. name@gmail.com or mail-tester address)"
                      className="bg-white border-slate-200 text-slate-900 shadow-sm focus-visible:ring-amber-500"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleSendTest}
                      disabled={isSendingTest || isSubmitting || !subject || !content || !testEmail.trim()}
                      className="shrink-0 bg-white border-slate-300 text-slate-700 hover:bg-amber-50 hover:border-amber-400"
                    >
                      {isSendingTest ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                      Send Test Only
                    </Button>
                  </div>
                  <Button type="submit" disabled={isSubmitting || isSendingTest || !subject || !content || !list || recipients === 0} className="w-full md:w-auto bg-amber-500 hover:bg-amber-600 text-white shadow-sm">
                    {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    {list ? `Send to ${recipients} ${NEWSLETTERS[list].name} subscriber(s)` : 'Choose a newsletter'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Info/Stats sidebar */}
        <div className="space-y-6">
          <Card className="bg-white border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-lg text-slate-900 flex items-center gap-2">
                <Users className="h-5 w-5 text-amber-500" /> Audience
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {lists === null ? (
                <div className="flex items-center text-slate-500"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading…</div>
              ) : (
                <div className="space-y-4">
                  {lists.map(l => (
                    <div key={l.key} className="border-b border-slate-100 last:border-0 pb-3 last:pb-0">
                      <div className="text-3xl font-bold text-slate-900 tabular-nums">{l.active.toLocaleString()}</div>
                      <div className="text-sm font-medium text-amber-600">{l.name}</div>
                      <div className="text-xs text-slate-500">{l.day}</div>
                    </div>
                  ))}
                  <p className="text-xs text-slate-500 leading-relaxed bg-amber-50 p-3 rounded-md border border-amber-100">
                    The two lists are independent: someone on both gets each newsletter separately and can unsubscribe from either on its own.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

      </div>

      <ArchivePanel issues={issues} error={issuesError} onChanged={load} />
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

/** Archive of every issue sent + one-file export (HTML / PDF via print / plain text) for a chosen period. */
function ArchivePanel({ issues, error, onChanged }: { issues: IssueRow[] | null; error: string; onChanged: () => void }) {
  const now = new Date()
  const [which, setWhich] = React.useState<'all' | NewsletterKey>('all')
  const [months, setMonths] = React.useState('3') // '1' | '3' | '6' | '12' | '24' | 'custom'
  const [fromMonth, setFromMonth] = React.useState(`${now.getFullYear()}-01`)
  const [toMonth, setToMonth] = React.useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`)
  const [images, setImages] = React.useState(true)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [testingId, setTestingId] = React.useState<string | null>(null)
  const [archiveTestEmail, setArchiveTestEmail] = React.useState('')
  const [archiveTestResult, setArchiveTestResult] = React.useState<{ success?: boolean; error?: string; message?: string } | null>(null)

  let from: string, to: string
  if (months === 'custom') {
    const [fy, fm] = fromMonth.split('-').map(Number)
    const [ty, tm] = toMonth.split('-').map(Number)
    from = ymd(new Date(fy, fm - 1, 1))
    to = ymd(new Date(ty, tm, 0)) // last day of the "to" month
  } else {
    from = ymd(new Date(now.getFullYear(), now.getMonth() - (Number(months) - 1), 1))
    to = ymd(now)
  }
  const inPeriod = (issues ?? []).filter(i => (which === 'all' || i.newsletter === which) && i.issue_date >= from && i.issue_date <= to && i.status !== 'failed')
  const url = (format: 'html' | 'print' | 'txt') =>
    `/api/admin/newsletter-archive?${new URLSearchParams({ newsletter: which, from, to, format, images: images ? '1' : '0' })}`
  const badRange = from > to

  return (
    <Card className="bg-white border-slate-200 shadow-sm">
      <CardHeader className="border-b border-slate-100 pb-4">
        <CardTitle className="text-xl text-slate-900 flex items-center gap-2"><Archive className="h-5 w-5 text-amber-500" /> Newsletter archive</CardTitle>
        <CardDescription className="text-slate-500">
          Every issue sent (forwarded from Gmail, composed here, or automatic) is saved. Pick a period and download all of it as one file.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6 space-y-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Newsletter</span>
            <select value={which} onChange={e => setWhich(e.target.value as typeof which)} className="h-9 rounded-md border border-slate-200 px-2 bg-white">
              <option value="all">Both newsletters</option>
              {(Object.keys(NEWSLETTERS) as NewsletterKey[]).map(k => <option key={k} value={k}>{NEWSLETTERS[k].name}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Period</span>
            <select value={months} onChange={e => setMonths(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2 bg-white">
              <option value="1">This month</option>
              <option value="3">Last 3 months</option>
              <option value="6">Last 6 months</option>
              <option value="12">Last 12 months</option>
              <option value="24">Last 24 months</option>
              <option value="custom">Choose months…</option>
            </select>
          </label>
          {months === 'custom' && (
            <>
              <label className="text-sm">
                <span className="block text-xs font-semibold text-slate-600 mb-1">From</span>
                <input type="month" value={fromMonth} onChange={e => setFromMonth(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2" />
              </label>
              <label className="text-sm">
                <span className="block text-xs font-semibold text-slate-600 mb-1">To</span>
                <input type="month" value={toMonth} onChange={e => setToMonth(e.target.value)} className="h-9 rounded-md border border-slate-200 px-2" />
              </label>
            </>
          )}
          <label className="flex items-center gap-2 text-sm h-9">
            <input type="checkbox" checked={images} onChange={e => setImages(e.target.checked)} /> Include images
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600 mr-2">
            {badRange ? 'The “From” month is after the “To” month.' : <><strong>{inPeriod.length}</strong> issue(s), {fmt(from)} – {fmt(to)}</>}
          </span>
          {(['html', 'print', 'txt'] as const).map(f => (
            <a
              key={f}
              href={badRange || !inPeriod.length ? undefined : url(f)}
              target={f === 'print' ? '_blank' : undefined}
              rel="noreferrer"
              aria-disabled={badRange || !inPeriod.length}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-md border text-sm ${badRange || !inPeriod.length ? 'pointer-events-none opacity-40 border-slate-200' : 'border-slate-300 hover:border-amber-400 hover:bg-amber-50'}`}
            >
              {f === 'html' ? <><Download className="h-4 w-4" /> HTML file</> : f === 'print' ? <><Printer className="h-4 w-4" /> PDF (print)</> : <><FileText className="h-4 w-4" /> Text only (lightest)</>}
            </a>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
          <Input
            type="email"
            value={archiveTestEmail}
            onChange={e => setArchiveTestEmail(e.target.value)}
            placeholder="Enter one e-mail to test any archived issue below (e.g. rankit2883@gmail.com or mail-tester)"
            className="bg-white border-slate-200 text-slate-900 shadow-sm focus-visible:ring-amber-500"
          />
          <span className="text-xs text-slate-500 whitespace-nowrap">Then click the send icon on a row</span>
        </div>

        {archiveTestResult && (
          <div className={`p-3 rounded-md text-sm border ${archiveTestResult.success ? 'bg-green-50 border-green-200 text-green-700' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>
            {archiveTestResult.success ? archiveTestResult.message : archiveTestResult.error}
          </div>
        )}

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="border border-slate-100 rounded-md max-h-80 overflow-y-auto" data-lenis-prevent>
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="p-2.5 text-left">Date</th><th className="p-2.5 text-left">Issue</th><th className="p-2.5 text-left hidden md:table-cell">Sent</th><th className="w-20 text-right pr-3">Actions</th></tr>
            </thead>
            <tbody>
              {issues === null && <tr><td colSpan={4} className="p-4 text-center text-slate-500"><Loader2 className="inline h-4 w-4 animate-spin" /></td></tr>}
              {issues !== null && inPeriod.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-500">No issues in this period.</td></tr>}
              {inPeriod.map(i => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="p-2.5 whitespace-nowrap text-slate-600">{fmt(i.issue_date)}</td>
                  <td className="p-2.5">
                    <span className="block">{i.title}</span>
                    <span className="text-xs text-slate-500">{NEWSLETTERS[i.newsletter]?.name ?? i.newsletter} · {i.source === 'gmail' ? 'from Gmail' : i.source === 'admin' ? 'composed here' : 'automatic'}</span>
                  </td>
                  <td className="p-2.5 text-slate-600 hidden md:table-cell whitespace-nowrap">
                    {i.status === 'sending' ? 'sending…' : `${i.sent_count}${i.failed_count ? ` (${i.failed_count} failed)` : ''}`}
                  </td>
                  <td className="p-2.5">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        title={archiveTestEmail.trim() ? `Send test to ${archiveTestEmail.trim()}` : 'Enter a test e-mail above first'}
                        disabled={testingId === i.id || !archiveTestEmail.trim()}
                        onClick={async () => {
                          setTestingId(i.id)
                          setArchiveTestResult(null)
                          const res = await sendTestArchivedIssue(i.id, archiveTestEmail)
                          setArchiveTestResult(res)
                          setTestingId(null)
                        }}
                        className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 disabled:opacity-40 disabled:hover:text-slate-400 disabled:hover:bg-transparent"
                      >
                        {testingId === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      </button>
                      <button
                        title="Remove from archive"
                        disabled={busyId === i.id}
                        onClick={async () => {
                          if (!confirm(`Remove “${i.title}” from the archive? (It has already been sent; this only deletes the saved copy.)`)) return
                          setBusyId(i.id)
                          const res = await deleteIssue(i.id)
                          setBusyId(null)
                          if (!res.success) alert(res.error)
                          onChanged()
                        }}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        {busyId === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
