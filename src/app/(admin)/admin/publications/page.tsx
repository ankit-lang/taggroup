import { getAdminPublications, deletePublication } from '@/actions/publication.actions'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Trash2, Plus, ExternalLink, FileText, Pencil } from 'lucide-react'
import Link from 'next/link'
import { StatusBadge } from '@/components/admin/BlogEditor'
import type { EditablePublication } from '@/components/admin/PublicationEditor'
import { RefreshWhenScheduledGoesLive } from '@/components/admin/RefreshWhenScheduledGoesLive'
import { blogStatus, formatIst, type BlogStatus } from '@/lib/blog-schedule'

export const dynamic = 'force-dynamic'

type Filter = 'all' | BlogStatus
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'published', label: 'Published' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'draft', label: 'Drafts' },
]

export default async function AdminPublicationsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: filterParam } = await searchParams
  const filter = FILTERS.some(f => f.key === filterParam) ? (filterParam as Filter) : 'all'

  const now = new Date()
  type Row = EditablePublication & { image_url?: string | null; created_at: string }
  const rows = ((await getAdminPublications()) as Row[])
    .map((p) => ({ ...p, _status: blogStatus(p, now) as BlogStatus, _date: p.published_at || p.created_at }))
    // Scheduled first (soonest on top), then everything else newest first.
    .sort((a, b) => {
      if (a._status === 'scheduled' && b._status === 'scheduled') return +new Date(a._date) - +new Date(b._date)
      if (a._status === 'scheduled') return -1
      if (b._status === 'scheduled') return 1
      return +new Date(b._date) - +new Date(a._date)
    })
  const counts = Object.fromEntries(FILTERS.map(f => [f.key, f.key === 'all' ? rows.length : rows.filter(r => r._status === f.key).length]))
  const visible = filter === 'all' ? rows : rows.filter(r => r._status === filter)

  return (
    <div className="space-y-6 text-slate-900">
      <RefreshWhenScheduledGoesLive times={rows.filter(r => r._status === 'scheduled').map(r => r._date)} />

      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Manage Publications</h1>
        <Button asChild className="bg-amber-500 hover:bg-amber-600 text-white">
          <Link href="/admin/publications/new"><Plus className="mr-2 h-4 w-4" /> New Publication</Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(f => (
          <Link
            key={f.key}
            href={f.key === 'all' ? '/admin/publications' : `/admin/publications?status=${f.key}`}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${filter === f.key ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {f.label} <span className="opacity-70">({counts[f.key]})</span>
          </Link>
        ))}
      </div>

      <div className="border border-slate-200 bg-white rounded-md shadow-sm">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="border-slate-200">
              <TableHead className="text-slate-500 font-semibold w-[38%]">Publication</TableHead>
              <TableHead className="text-slate-500 font-semibold">Category</TableHead>
              <TableHead className="text-slate-500 font-semibold">Status</TableHead>
              <TableHead className="text-slate-500 font-semibold">Publication date (IST)</TableHead>
              <TableHead className="text-right text-slate-500 font-semibold">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length > 0 ? (
              visible.map((pub) => (
                <TableRow key={pub.id} className="border-slate-200 hover:bg-slate-50">
                  <TableCell>
                    <Link href={`/admin/publications/${pub.id}/edit`} className="flex items-center gap-3 hover:text-amber-700">
                      {pub.image_url ? (
                        <div className="w-10 h-10 rounded bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={pub.image_url} alt={pub.title} className="w-full h-full object-cover" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5 text-slate-400" />
                        </div>
                      )}
                      <span className="font-medium line-clamp-2">{pub.title}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-100 font-medium">
                      {pub.category}
                    </Badge>
                  </TableCell>
                  <TableCell><StatusBadge status={pub._status} /></TableCell>
                  <TableCell className="text-slate-600 text-sm">
                    {pub._status === 'scheduled' ? (
                      <span className="text-sky-700">Goes live {formatIst(pub._date, { withTime: true })}</span>
                    ) : pub._status === 'draft' ? (
                      <span className="text-slate-400">{pub.published_at ? `Planned: ${formatIst(pub.published_at, { withTime: true })}` : '—'}</span>
                    ) : (
                      formatIst(pub._date)
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button variant="outline" size="sm" asChild className="border-slate-200 hover:bg-slate-100 text-slate-700 h-8">
                        <Link href={`/admin/publications/${pub.id}/edit`}><Pencil className="h-3.5 w-3.5 mr-1" /> Edit</Link>
                      </Button>
                      {pub._status === 'published' && (
                        <Button variant="outline" size="sm" asChild className="border-slate-200 hover:bg-slate-100 text-slate-700 h-8">
                          <Link href={`/publications/${pub.slug}`} target="_blank">
                            <ExternalLink className="h-3.5 w-3.5 mr-1" /> View
                          </Link>
                        </Button>
                      )}
                      <form action={async () => {
                        'use server'
                        await deletePublication(pub.id)
                      }}>
                        <Button variant="destructive" size="sm" type="submit" className="h-8">
                          <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                        </Button>
                      </form>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-12 bg-white text-slate-500 rounded-b-md">
                  <div className="flex flex-col items-center justify-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-2">
                      <FileText className="h-6 w-6 text-slate-400" />
                    </div>
                    <p className="font-medium text-slate-900">{filter === 'all' ? 'No publications found' : `No ${filter} publications`}</p>
                    <p className="text-sm">Get started by creating your first publication.</p>
                    <Button asChild variant="outline" className="mt-4 border-slate-200 text-slate-700">
                      <Link href="/admin/publications/new">Create Publication</Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
