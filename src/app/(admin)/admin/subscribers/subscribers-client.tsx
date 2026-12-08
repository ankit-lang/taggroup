'use client'

import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2, UserPlus, X, Search, Pencil, Trash2, Check, Download } from 'lucide-react'
import { DateRangeFilter, inRange, selectBox, type DateRange } from '@/components/admin/date-range-filter'
import { formatIst } from '@/lib/blog-schedule'
import {
  addEmailsToList,
  deleteFromList,
  getListsOverview,
  setListStatus,
  updateListEmail,
  type ListSubscriber,
  type ListSummary,
} from '@/actions/subscriber.actions'
import { NEWSLETTERS, parseEmailList, type NewsletterKey } from '@/lib/newsletters'

type Overview = { subscribers: ListSubscriber[]; lists: ListSummary[]; error?: string }
type Msg = { ok: boolean; text: string } | null
type Res = { success: boolean; message?: string; error?: string }

export default function SubscribersClient({ initial }: { initial: Overview }) {
  const [data, setData] = React.useState<Overview>(initial)
  const [list, setList] = React.useState<NewsletterKey>(initial.lists[0]?.key ?? 'capital_growth')
  const [query, setQuery] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState<'active' | 'unsubscribed' | 'all'>('active')
  const [range, setRange] = React.useState<DateRange>({ from: '', to: '' })
  const [rangeKey, setRangeKey] = React.useState(0)
  const [sort, setSort] = React.useState('newest')
  const [emailEdit, setEmailEdit] = React.useState<{ id: string; value: string } | null>(null)
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [busy, setBusy] = React.useState<string | null>(null)
  const [msg, setMsg] = React.useState<Msg>(initial.error ? { ok: false, text: initial.error } : null)
  const [pasteEmails, setPasteEmails] = React.useState('')

  const nl = NEWSLETTERS[list]
  const other = (Object.keys(NEWSLETTERS) as NewsletterKey[]).find(k => k !== list)!
  const onOther = React.useMemo(
    () => new Set(data.subscribers.filter(s => s.newsletter === other && s.status === 'active').map(s => s.email)),
    [data.subscribers, other]
  )

  const visible = data.subscribers
    .filter(s => {
      if (s.newsletter !== list) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (query) {
        const q = query.toLowerCase()
        if (![s.email, s.name, s.company].some(v => v?.toLowerCase().includes(q))) return false
      }
      return inRange(s.created_at, range)
    })
    .sort((a, b) => {
      if (sort === 'oldest') return +new Date(a.created_at) - +new Date(b.created_at)
      if (sort === 'email_asc') return a.email.localeCompare(b.email)
      if (sort === 'email_desc') return b.email.localeCompare(a.email)
      return +new Date(b.created_at) - +new Date(a.created_at)
    })

  const filtersActive = statusFilter !== 'active' || !!range.from || !!range.to || sort !== 'newest' || !!query
  const allVisibleSelected = visible.length > 0 && visible.every(s => selected.has(s.id))
  const pasteCount = parseEmailList(pasteEmails).length

  function switchList(k: NewsletterKey) {
    setList(k)
    setSelected(new Set())
    setEmailEdit(null)
  }

  function clearFilters() {
    setStatusFilter('active'); setRange({ from: '', to: '' }); setSort('newest'); setQuery(''); setRangeKey(k => k + 1)
  }

  function exportCsv() {
    const q = (v: string | null) => `"${(v ?? '').replace(/"/g, '""')}"`
    const lines = [
      ['Email', 'Name', 'Company', 'Designation', 'Status', 'Source', 'Joined (IST)'].join(','),
      ...visible.map(s => [q(s.email), q(s.name), q(s.company), q(s.designation), s.status, q(s.source), q(formatIst(s.created_at))].join(',')),
    ]
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${list.replace('_', '-')}-subscribers${statusFilter === 'all' ? '' : '-' + statusFilter}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function run(label: string, fn: () => Promise<Res>) {
    setBusy(label)
    setMsg(null)
    try {
      const res = await fn()
      setMsg(res.success ? { ok: true, text: res.message || 'Done.' } : { ok: false, text: res.error || 'Failed.' })
      if (res.success) {
        setData(await getListsOverview())
        setSelected(new Set())
      }
      return res.success
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
      return false
    } finally {
      setBusy(null)
    }
  }

  const toggle = (id: string) =>
    setSelected(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const toggleAll = () =>
    setSelected(prev => {
      const n = new Set(prev)
      visible.forEach(s => (allVisibleSelected ? n.delete(s.id) : n.add(s.id)))
      return n
    })
  const selectedRows = data.subscribers.filter(s => selected.has(s.id))

  return (
    <div className="space-y-6 text-slate-900">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Subscribers</h1>
        <p className="text-sm text-slate-500 mt-1">
          Each newsletter has its own, independent list. Adding, unsubscribing or deleting someone here only affects the list you are viewing.
        </p>
      </div>

      {/* The two lists */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.lists.map(l => (
          <button
            key={l.key}
            onClick={() => switchList(l.key)}
            className={`text-left rounded-xl border p-5 transition ${list === l.key ? 'border-amber-400 bg-amber-50 shadow-sm' : 'border-slate-200 bg-white hover:border-amber-300'}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold text-lg">{l.name}</span>
              <span className="text-xs uppercase tracking-wide text-amber-700">{l.day}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums">{l.active}</span>
              <span className="text-sm text-slate-500">active{l.total > l.active ? ` · ${l.total - l.active} unsubscribed` : ''}</span>
            </div>
          </button>
        ))}
      </div>

      {msg && (
        <div className={`p-3 rounded-md text-sm border whitespace-pre-wrap ${msg.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-rose-50 border-rose-200 text-rose-600'}`}>
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] gap-6">
        <Card className="bg-white border-slate-200 shadow-sm h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><UserPlus className="h-4 w-4 text-amber-500" /> Add to {nl.name}</CardTitle>
            <CardDescription>
              Paste e-mails in any format. Addresses already on this list are skipped; people who unsubscribed are not re-added.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <textarea
              value={pasteEmails}
              onChange={e => setPasteEmails(e.target.value)}
              placeholder={'kim@example.com\nlee@example.co.kr, park@example.com'}
              data-lenis-prevent
              className="w-full h-32 text-sm border border-slate-200 rounded-md p-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <Button
              className="w-full bg-amber-500 hover:bg-amber-600 text-white"
              disabled={!!busy || !pasteCount}
              onClick={() => run('paste', () => addEmailsToList(pasteEmails, list)).then(ok => ok && setPasteEmails(''))}
            >
              {busy === 'paste' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              Add {pasteCount || ''} to {nl.name}
            </Button>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200 shadow-sm">
          <CardHeader className="pb-3 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-base">
                {nl.name} <span className="text-slate-400 font-normal">({visible.length})</span>
              </CardTitle>
              <div className="relative ml-auto">
                <Search className="h-4 w-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input placeholder="Search e-mail, name, company" value={query} onChange={e => setQuery(e.target.value)} className="pl-8 w-64 bg-white" />
              </div>
              <select aria-label="Status" value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} className={selectBox}>
                <option value="active">Active only</option>
                <option value="unsubscribed">Unsubscribed only</option>
                <option value="all">Active + unsubscribed</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DateRangeFilter key={rangeKey} value={range} onChange={setRange} label="Joined" />
              <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)} className={selectBox}>
                <option value="newest">Sort: newest first</option>
                <option value="oldest">Sort: oldest first</option>
                <option value="email_asc">Sort: e-mail A–Z</option>
                <option value="email_desc">Sort: e-mail Z–A</option>
              </select>
              {filtersActive && (
                <Button size="sm" variant="ghost" onClick={clearFilters} className="text-slate-600"><X className="h-3.5 w-3.5 mr-1" /> Clear filters</Button>
              )}
              <Button size="sm" variant="outline" onClick={exportCsv} disabled={visible.length === 0} className="ml-auto">
                <Download className="h-3.5 w-3.5 mr-1.5" /> Export CSV ({visible.length})
              </Button>
            </div>

            {selected.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-100 rounded-md p-2">
                <span className="text-sm font-medium px-1">{selected.size} selected</span>
                {selectedRows.some(s => s.status === 'active') && (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => confirm(`Unsubscribe ${selected.size} from ${nl.name}?`) && run('bulk', () => setListStatus([...selected], 'unsubscribed'))}>
                    Unsubscribe
                  </Button>
                )}
                {selectedRows.some(s => s.status !== 'active') && (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => run('bulk', () => setListStatus([...selected], 'active'))}>
                    Re-subscribe
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  disabled={!!busy}
                  onClick={() => confirm(`Delete ${selected.size} subscription(s) from ${nl.name} permanently? Their other newsletter is not affected.`) && run('bulk', () => deleteFromList([...selected]))}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                </Button>
                <button className="text-xs text-slate-500 ml-auto px-2" onClick={() => setSelected(new Set())}>Clear</button>
                {busy === 'bulk' && <Loader2 className="h-4 w-4 animate-spin text-amber-500" />}
              </div>
            )}
          </CardHeader>
          <CardContent className="p-0 max-h-[70vh] overflow-y-auto" data-lenis-prevent>
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-10 p-3 text-left"><input type="checkbox" checked={allVisibleSelected} onChange={toggleAll} aria-label="Select all" /></th>
                  <th className="p-3 text-left">E-mail</th>
                  <th className="p-3 text-left hidden lg:table-cell">Name / company</th>
                  <th className="p-3 text-left hidden md:table-cell">Joined</th>
                </tr>
              </thead>
              <tbody>
                {visible.length === 0 && (
                  <tr><td colSpan={4} className="p-6 text-center text-slate-500">No subscribers here yet.</td></tr>
                )}
                {visible.map(s => (
                  <tr key={s.id} className={`border-t border-slate-100 hover:bg-slate-50 ${selected.has(s.id) ? 'bg-amber-50/60' : ''}`}>
                    <td className="p-3"><input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Select ${s.email}`} /></td>
                    <td className="p-3">
                      {emailEdit?.id === s.id ? (
                        <form
                          className="flex items-center gap-1"
                          onSubmit={e => {
                            e.preventDefault()
                            run('row', () => updateListEmail(s.id, emailEdit.value)).then(ok => ok && setEmailEdit(null))
                          }}
                        >
                          <input
                            autoFocus
                            type="email"
                            value={emailEdit.value}
                            onChange={e => setEmailEdit({ id: s.id, value: e.target.value })}
                            onKeyDown={e => e.key === 'Escape' && setEmailEdit(null)}
                            className="h-7 w-56 text-sm border border-amber-300 rounded px-2 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          />
                          <button type="submit" title="Save" disabled={!!busy} className="p-1 rounded text-green-600 hover:bg-green-50"><Check className="h-4 w-4" /></button>
                          <button type="button" title="Cancel" onClick={() => setEmailEdit(null)} className="p-1 rounded text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                        </form>
                      ) : (
                        <div className="group/email flex flex-wrap items-center gap-1.5">
                          <span className={s.status === 'active' ? '' : 'text-slate-400 line-through'}>{s.email}</span>
                          {s.status !== 'active' && <span className="text-[10px] uppercase text-slate-400">unsubscribed</span>}
                          {onOther.has(s.email) && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500" title={`Also subscribed to ${NEWSLETTERS[other].name} (separately)`}>
                              also {NEWSLETTERS[other].name.replace('TAG ', '')}
                            </span>
                          )}
                          <button title="Edit e-mail" onClick={() => setEmailEdit({ id: s.id, value: s.email })} className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 opacity-0 group-hover/email:opacity-100 focus:opacity-100">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            title={s.status === 'active' ? `Unsubscribe from ${nl.name}` : `Re-subscribe to ${nl.name}`}
                            disabled={!!busy}
                            onClick={() => (s.status !== 'active' || confirm(`Unsubscribe ${s.email} from ${nl.name}?`)) && run('row', () => setListStatus([s.id], s.status === 'active' ? 'unsubscribed' : 'active'))}
                            className="text-[11px] px-1.5 py-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-0 group-hover/email:opacity-100 focus:opacity-100"
                          >
                            {s.status === 'active' ? 'Unsubscribe' : 'Re-subscribe'}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-slate-600 hidden lg:table-cell">
                      {[s.name, [s.designation, s.company].filter(Boolean).join(', ')].filter(Boolean).join(' · ') || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="p-3 text-slate-500 hidden md:table-cell whitespace-nowrap">{formatIst(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
