import { requireAdminPage } from '@/lib/auth/admin'
import { getAdminMediaItems } from '@/actions/media.actions'
import MediaAdmin from './media-admin'

export const dynamic = 'force-dynamic'

export default async function AdminMediaPage() {
  await requireAdminPage('editor')
  const { items, error } = await getAdminMediaItems()
  return <MediaAdmin initial={items} initialError={error} />
}
