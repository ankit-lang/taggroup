import Link from 'next/link'
import { getPublicationForEdit } from '@/actions/publication.actions'
import { PublicationEditor } from '@/components/admin/PublicationEditor'

export const dynamic = 'force-dynamic'

export default async function EditPublicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { publication, error } = await getPublicationForEdit(id)

  if (!publication) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4 text-slate-700">
        <p className="text-lg font-semibold">Couldn&apos;t open this publication</p>
        <p className="text-sm text-slate-500">{error}</p>
        <Link href="/admin/publications" className="text-sm font-medium text-amber-700 hover:underline">← Back to Publications</Link>
      </div>
    )
  }

  return <PublicationEditor key={publication.id} initial={publication} />
}
