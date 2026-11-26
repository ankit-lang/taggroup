'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, Mail, Phone, Building2, Calendar, MoreHorizontal, LayoutGrid, List as ListIcon, CheckCircle2, Archive, Trash2, ArrowRight, Pencil, Loader2, X, Download } from 'lucide-react';
import { DateRangeFilter, inRange, selectBox, type DateRange } from '@/components/admin/date-range-filter';
import { formatIst } from '@/lib/blog-schedule';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { toast } from 'sonner';

import { updateInquiryStatus, deleteInquiry, updateInquiry, type LeadEdit } from '@/actions/contact.actions';

/** Normalised status: new | contacted | archived. */
function statusKey(status?: string | null) {
  const s = (status || 'new').toLowerCase();
  if (s === 'new' || s === 'pending') return 'new';
  if (s === 'archived' || s === 'resolved') return 'archived';
  return 'contacted';
}

const EDIT_FIELDS: { key: keyof LeadEdit; label: string; type?: string; textarea?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'company', label: 'Company' },
  { key: 'designation', label: 'Designation' },
  { key: 'service', label: 'Service / interest' },
  { key: 'message', label: 'Message', textarea: true },
];

export default function InquiriesClient({ initialData }: { initialData: any[] }) {
  const [inquiries, setInquiries] = useState(initialData);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // type
  const [statusFilter, setStatusFilter] = useState('all');
  const [range, setRange] = useState<DateRange>({ from: '', to: '' });
  const [sort, setSort] = useState('newest');
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [rangeKey, setRangeKey] = useState(0); // remounts the date filter on "Clear"

  const [selectedInquiry, setSelectedInquiry] = useState<any | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<LeadEdit>({});
  const [saving, setSaving] = useState(false);

  const filteredData = useMemo(() => {
    let data = [...inquiries];

    if (search) {
      const q = search.toLowerCase();
      data = data.filter(i =>
        [i.name, i.email, i.phone, i.company, i.designation, i.service, i.message]
          .some((v: string | null) => v && String(v).toLowerCase().includes(q))
      );
    }
    if (filter !== 'all') data = data.filter(i => (i.type || 'contact') === filter);
    if (statusFilter !== 'all') data = data.filter(i => statusKey(i.status) === statusFilter);
    data = data.filter(i => inRange(i.created_at, range));

    const byText = (k: string) => (a: any, b: any) => String(a[k] || '').localeCompare(String(b[k] || ''), undefined, { sensitivity: 'base' });
    const byDate = (a: any, b: any) => +new Date(a.created_at) - +new Date(b.created_at);
    if (sort === 'newest') data.sort((a, b) => byDate(b, a));
    else if (sort === 'oldest') data.sort(byDate);
    else if (sort === 'name_asc') data.sort(byText('name'));
    else if (sort === 'name_desc') data.sort((a, b) => byText('name')(b, a));
    else if (sort === 'company_asc') data.sort((a, b) => (!a.company ? 1 : !b.company ? -1 : byText('company')(a, b)));

    return data;
  }, [inquiries, search, filter, statusFilter, range, sort]);

  const typeCount = (t: string) => t === 'all' ? inquiries.length : inquiries.filter((i: any) => (i.type || 'contact') === t).length;
  const filtersActive = !!search || filter !== 'all' || statusFilter !== 'all' || !!range.from || !!range.to || sort !== 'newest';
  const clearFilters = () => { setSearch(''); setFilter('all'); setStatusFilter('all'); setRange({ from: '', to: '' }); setSort('newest'); setRangeKey(k => k + 1); };

  const openInquiry = (inquiry: any, edit = false) => {
    setSelectedInquiry(inquiry);
    setEditing(edit);
    setDraft(Object.fromEntries([...EDIT_FIELDS.map(f => [f.key, inquiry[f.key] ?? '']), ['status', statusKey(inquiry.status)]]));
  };

  const saveEdit = async () => {
    if (!selectedInquiry) return;
    setSaving(true);
    const res = await updateInquiry(selectedInquiry.id, draft);
    setSaving(false);
    if (!res.success) { toast.error(res.error); return; }
    const updated = { ...selectedInquiry, ...res.data };
    setInquiries(prev => prev.map(i => i.id === updated.id && i.source_table === updated.source_table ? updated : i));
    setSelectedInquiry(updated);
    setEditing(false);
    toast.success('Inquiry updated');
  };

  const handleStatusUpdate = async (id: string, sourceTable: string, newStatus: string) => {
    try {
      // Map 'contacted' -> 'read' and 'archived' -> 'read' for compatibility with `contacts` table constraint
      const safeStatus = (sourceTable === 'contacts' && (newStatus === 'contacted' || newStatus === 'archived')) 
        ? 'read' 
        : newStatus;

      const res = await updateInquiryStatus(id, sourceTable, safeStatus);
      if (!res.success) throw new Error(res.error);
      
      setInquiries(prev => prev.map(i => i.id === id && i.source_table === sourceTable ? { ...i, status: safeStatus } : i));
      if (selectedInquiry && selectedInquiry.id === id) {
        setSelectedInquiry({ ...selectedInquiry, status: safeStatus });
      }
      toast.success(`Marked as ${safeStatus}`);
    } catch (err: any) {
      toast.error('Failed to update status: ' + err.message);
      console.error(err);
    }
  };

  const handleDelete = async (id: string, sourceTable: string) => {
    if (!confirm('Are you sure you want to delete this inquiry?')) return;
    try {
      const res = await deleteInquiry(id, sourceTable);
      if (!res.success) throw new Error(res.error);
      setInquiries(prev => prev.filter(i => !(i.id === id && i.source_table === sourceTable)));
      toast.success('Inquiry deleted');
    } catch (err: any) {
      toast.error('Failed to delete: ' + err.message);
      console.error(err);
    }
  };

  const exportCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const STATUS_LABEL: Record<string, string> = { new: 'New / Unread', contacted: 'In Progress', archived: 'Archived' };
    const TYPE_LABEL: Record<string, string> = { contact: 'Contact Form', enquiry: 'Enquiry', newsletter: 'Newsletter', chatbot: 'AI Chatbot' };
    const headers = ['Date (IST)', 'Type', 'Status', 'Name', 'Email', 'Phone', 'Company', 'Designation', 'Service', 'Newsletters', 'Message', 'Source page'];
    const rows = filteredData.map((i: any) => [
      formatIst(i.created_at, { withTime: true }),
      TYPE_LABEL[i.type] || i.type || 'Contact Form',
      STATUS_LABEL[statusKey(i.status)],
      i.name, i.email, i.phone, i.company, i.designation, i.service,
      Array.isArray(i.newsletters) ? i.newsletters.join('; ') : '',
      i.message, i.source_url,
    ].map(esc).join(','));
    // BOM so Excel opens UTF-8 (₹, accents, Korean) correctly.
    const blob = new Blob(['\ufeff' + [headers.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `tag-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    toast.success(`Exported ${rows.length} inquir${rows.length === 1 ? 'y' : 'ies'}`);
  };

  const getStatusBadge = (status: string) => {
    const s = (status || 'new').toLowerCase();
    if (s === 'new' || s === 'pending') return <Badge className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-0 shadow-none">New / Unread</Badge>;
    if (s === 'in progress' || s === 'contacted') return <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-0 shadow-none">In Progress</Badge>;
    return <Badge className="bg-slate-100 text-slate-600 hover:bg-slate-200 border-0 shadow-none">Archived</Badge>;
  };

  const getTypeBadge = (type: string) => {
    if (type === 'newsletter') return <Badge className="bg-purple-50 text-purple-700 border-purple-200/60 shadow-none">Newsletter</Badge>;
    if (type === 'chatbot') return <Badge className="bg-sky-50 text-sky-700 border-sky-200/60 shadow-none">AI Chatbot</Badge>;
    return <Badge className="bg-amber-50 text-amber-700 border-amber-200/60 shadow-none">Contact Form</Badge>;
  };

  return (
    <div className="w-full flex flex-col min-h-screen p-8 bg-slate-50 text-slate-900">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Contact Inquiries</h1>
          <p className="text-slate-500 mt-2">Manage and view all incoming leads, newsletters, and contact submissions.</p>
        </div>
        <Button variant="outline" onClick={exportCSV} disabled={filteredData.length === 0}>
          <Download className="h-4 w-4 mr-2" /> Export CSV ({filteredData.length})
        </Button>
      </div>

      {/* Toolbar */}
      <div className="mb-6 p-4 bg-white rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex flex-wrap gap-2">
            {[['all', 'All'], ['contact', 'Contact Forms'], ['newsletter', 'Newsletters'], ['chatbot', 'Chatbot']].map(([key, label]) => (
              <Button key={key} variant={filter === key ? 'default' : 'ghost'} onClick={() => setFilter(key)} className={filter !== key ? 'text-slate-600' : ''}>
                {label} ({typeCount(key)})
              </Button>
            ))}
          </div>
          <div className="flex gap-3 w-full md:w-auto">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                type="text"
                placeholder="Search name, email, phone, company…"
                className="pl-9 bg-slate-50 border-slate-200"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <div className="flex bg-slate-100 rounded-md p-1 border border-slate-200">
              <Button variant="ghost" size="sm" className={`px-2 py-1 h-8 ${view === 'grid' ? 'bg-white shadow-sm' : ''}`} onClick={() => setView('grid')} title="Cards">
                <LayoutGrid className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" className={`px-2 py-1 h-8 ${view === 'table' ? 'bg-white shadow-sm' : ''}`} onClick={() => setView('table')} title="Table">
                <ListIcon className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <select aria-label="Status" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={selectBox}>
            <option value="all">Status: all</option>
            <option value="new">New / Unread</option>
            <option value="contacted">In Progress</option>
            <option value="archived">Archived</option>
          </select>
          <DateRangeFilter key={rangeKey} value={range} onChange={setRange} label="Date" />
          <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value)} className={selectBox}>
            <option value="newest">Sort: newest first</option>
            <option value="oldest">Sort: oldest first</option>
            <option value="name_asc">Sort: name A–Z</option>
            <option value="name_desc">Sort: name Z–A</option>
            <option value="company_asc">Sort: company A–Z</option>
          </select>
          <span className="ml-auto text-sm text-slate-500">
            Showing <strong className="text-slate-800">{filteredData.length}</strong> of {inquiries.length}
          </span>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="text-slate-600"><X className="h-3.5 w-3.5 mr-1" /> Clear filters</Button>
          )}
        </div>
      </div>

      {filteredData.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-xl border border-slate-200 shadow-sm">
          <Mail className="h-10 w-10 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900">No inquiries found</h3>
          <p className="text-slate-500">Try adjusting your search or filters.</p>
        </div>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredData.map((inquiry: any) => (
            <Card key={`${inquiry.source_table}-${inquiry.id}`} className="bg-white border border-slate-200 hover:border-amber-400/60 shadow-sm hover:shadow-md transition-all rounded-xl overflow-hidden cursor-pointer flex flex-col" onClick={() => openInquiry(inquiry)}>
              <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-start justify-between">
                <div className="flex gap-3 items-center">
                  <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-sm">
                    {inquiry.name?.substring(0, 2).toUpperCase() || 'UN'}
                  </div>
                  <div>
                    <CardTitle className="text-base text-slate-900">{inquiry.name}</CardTitle>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatIst(inquiry.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {getTypeBadge(inquiry.type)}
                  {getStatusBadge(inquiry.status)}
                </div>
              </CardHeader>
              
              <CardContent className="pt-4 flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-4 mb-4">
                  {inquiry.email && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Mail className="h-4 w-4 text-slate-400" />
                      <span className="truncate">{inquiry.email}</span>
                    </div>
                  )}
                  {inquiry.phone && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Phone className="h-4 w-4 text-slate-400" />
                      <span>{inquiry.phone}</span>
                    </div>
                  )}
                  {inquiry.company && (
                    <div className="flex items-center gap-2 text-sm text-slate-600">
                      <Building2 className="h-4 w-4 text-slate-400" />
                      <span className="truncate">{inquiry.company}</span>
                    </div>
                  )}
                </div>

                {inquiry.message && (
                  <div className="bg-slate-50 border-l-2 border-amber-500 rounded-r-lg p-3.5">
                    <p className="text-sm text-slate-700 leading-relaxed font-normal line-clamp-2">
                      {inquiry.message}
                    </p>
                  </div>
                )}
              </CardContent>

              <CardFooter className="pt-3 pb-3 border-t border-slate-100 flex justify-between items-center bg-slate-50/50" onClick={e => e.stopPropagation()}>
                {(!inquiry.status || inquiry.status === 'new' || inquiry.status === 'pending') ? (
                  <Button variant="ghost" size="sm" className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => handleStatusUpdate(inquiry.id, inquiry.source_table, 'contacted')}>
                    <CheckCircle2 className="h-4 w-4 mr-1.5" /> Mark as Read
                  </Button>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">Read</span>
                )}
                
                <div className="flex gap-1">
                  {inquiry.email && (
                    <Button variant="ghost" size="sm" className="text-slate-600 hover:text-amber-600" asChild>
                      <a href={`mailto:${inquiry.email}?subject=Re: Your Inquiry with TAG Advisors`}><ArrowRight className="h-4 w-4 mr-1.5" /> Reply</a>
                    </Button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer">
                      <MoreHorizontal className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" style={{ background: '#fff', border: '1px solid #e4e8ee', color: '#1a2332' }}>
                      <DropdownMenuItem onClick={() => openInquiry(inquiry, true)}>
                        <Pencil className="h-4 w-4 mr-2" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleStatusUpdate(inquiry.id, inquiry.source_table, 'archived')}>
                        <Archive className="h-4 w-4 mr-2" /> Archive
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive focus:bg-destructive/10" onClick={() => handleDelete(inquiry.id, inquiry.source_table)}>
                        <Trash2 className="h-4 w-4 mr-2" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredData.map((inquiry: any) => (
                <tr key={`${inquiry.source_table}-${inquiry.id}`} className="hover:bg-slate-50 cursor-pointer" onClick={() => openInquiry(inquiry)}>
                  <td className="px-4 py-3">{getStatusBadge(inquiry.status)}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{inquiry.name} <br/><span className="text-xs font-normal text-slate-500">{getTypeBadge(inquiry.type)}</span></td>
                  <td className="px-4 py-3 text-slate-600">{inquiry.email}<br/>{inquiry.phone}</td>
                  <td className="px-4 py-3 text-slate-600">{inquiry.company}</td>
                  <td className="px-4 py-3 text-slate-500">{formatIst(inquiry.created_at)}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer">
                        <MoreHorizontal className="h-4 w-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" style={{ background: '#fff', border: '1px solid #e4e8ee', color: '#1a2332' }}>
                        <DropdownMenuItem onClick={() => openInquiry(inquiry, true)}>Edit</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleStatusUpdate(inquiry.id, inquiry.source_table, 'contacted')}>Mark as Read</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleStatusUpdate(inquiry.id, inquiry.source_table, 'archived')}>Archive</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(inquiry.id, inquiry.source_table)}>Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Slide-Over Sheet */}
      <Sheet open={!!selectedInquiry} onOpenChange={(open) => { if (!open) { setSelectedInquiry(null); setEditing(false); } }}>
        <SheetContent className="sm:max-w-md w-full overflow-y-auto" style={{ background: '#fff', borderColor: '#e4e8ee', color: '#1a2332' }}>
          {selectedInquiry && (
            <>
              <SheetHeader className="mb-6 pb-4 border-b border-slate-100">
                <div className="flex justify-between items-start mb-2">
                  {getTypeBadge(selectedInquiry.type)}
                  {getStatusBadge(selectedInquiry.status)}
                </div>
                <div className="flex items-start justify-between gap-3">
                  <SheetTitle className="text-2xl text-slate-900">{selectedInquiry.name}</SheetTitle>
                  {!editing && (
                    <Button variant="outline" size="sm" onClick={() => openInquiry(selectedInquiry, true)} className="shrink-0">
                      <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
                    </Button>
                  )}
                </div>
                <SheetDescription>
                  Submitted on {formatIst(selectedInquiry.created_at, { withTime: true })}
                </SheetDescription>
              </SheetHeader>

              {editing ? (
                <form className="space-y-4" onSubmit={e => { e.preventDefault(); saveEdit(); }}>
                  {EDIT_FIELDS.map(f => (
                    <div key={f.key} className="space-y-1.5">
                      <label className="text-sm font-medium text-slate-700">{f.label}</label>
                      {f.textarea ? (
                        <textarea
                          rows={6}
                          value={(draft[f.key] as string) ?? ''}
                          onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))}
                          className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                      ) : (
                        <Input
                          type={f.type || 'text'}
                          required={f.key === 'name'}
                          value={(draft[f.key] as string) ?? ''}
                          onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))}
                          className="bg-white"
                        />
                      )}
                    </div>
                  ))}
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700">Status</label>
                    <select value={draft.status} onChange={e => setDraft(d => ({ ...d, status: e.target.value }))} className={`${selectBox} w-full`}>
                      <option value="new">New / Unread</option>
                      <option value="contacted">In Progress</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button type="submit" disabled={saving} className="bg-amber-500 hover:bg-amber-600 text-white">
                      {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Save changes
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
                  </div>
                </form>
              ) : (
              <div className="space-y-6">
                
                {/* Contact Details Grid */}
                <div className="grid grid-cols-1 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                  {selectedInquiry.email && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="h-4 w-4" /> <span className="text-sm font-medium">Email</span>
                      </div>
                      <a href={`mailto:${selectedInquiry.email}`} className="text-sm text-blue-600 hover:underline">{selectedInquiry.email}</a>
                    </div>
                  )}
                  {selectedInquiry.phone && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Phone className="h-4 w-4" /> <span className="text-sm font-medium">Phone</span>
                      </div>
                      <a href={`tel:${selectedInquiry.phone}`} className="text-sm text-blue-600 hover:underline">{selectedInquiry.phone}</a>
                    </div>
                  )}
                  {selectedInquiry.company && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Building2 className="h-4 w-4" /> <span className="text-sm font-medium">Company</span>
                      </div>
                      <span className="text-sm font-medium text-slate-900">{selectedInquiry.company}</span>
                    </div>
                  )}
                  {selectedInquiry.designation && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-medium text-slate-600">Designation</span>
                      <span className="text-sm text-slate-900 text-right">{selectedInquiry.designation}</span>
                    </div>
                  )}
                  {selectedInquiry.service && (
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-medium text-slate-600">Service</span>
                      <span className="text-sm text-slate-900 text-right">{selectedInquiry.service}</span>
                    </div>
                  )}
                </div>

                {/* Message */}
                {selectedInquiry.message && (
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2">Full Message</h4>
                    <div className="bg-slate-50 border-l-2 border-amber-500 rounded-r-lg p-4 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                      {selectedInquiry.message}
                    </div>
                  </div>
                )}

                {/* Newsletters */}
                {selectedInquiry.newsletters && selectedInquiry.newsletters.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-2">Requested Subscriptions</h4>
                    <div className="flex flex-wrap gap-2">
                      {selectedInquiry.newsletters.map((n: string) => (
                        <Badge key={n} variant="outline" className="bg-slate-50 text-slate-600">{n}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="pt-6 mt-6 border-t border-slate-100 flex flex-col gap-3">
                  <h4 className="text-sm font-semibold text-slate-900">Manage Lead</h4>
                  <div className="flex gap-2">
                    <Button variant="outline" className="w-full justify-start" onClick={() => handleStatusUpdate(selectedInquiry.id, selectedInquiry.source_table, 'contacted')}>
                      <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-500" /> Mark Contacted
                    </Button>
                    <Button variant="outline" className="w-full justify-start" onClick={() => handleStatusUpdate(selectedInquiry.id, selectedInquiry.source_table, 'archived')}>
                      <Archive className="mr-2 h-4 w-4 text-slate-500" /> Archive Lead
                    </Button>
                  </div>
                  {selectedInquiry.email && (
                    <Button className="w-full" asChild>
                      <a href={`mailto:${selectedInquiry.email}?subject=Re: Your Inquiry with TAG Advisors`}>
                        <Mail className="mr-2 h-4 w-4" /> Send Email Reply
                      </a>
                    </Button>
                  )}
                </div>
              </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>

    </div>
  );
}
