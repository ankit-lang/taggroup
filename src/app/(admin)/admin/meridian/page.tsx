import { requireAdminPage } from '@/lib/auth/admin'
import { getAdminMeridianIssues } from '@/actions/meridian.actions'
import MeridianAdmin from './meridian-admin'

export const dynamic = 'force-dynamic'

export default async function AdminMeridianPage() {
  await requireAdminPage('editor')
  const { issues, error } = await getAdminMeridianIssues()
  return <MeridianAdmin initial={issues} initialError={error} />
}
