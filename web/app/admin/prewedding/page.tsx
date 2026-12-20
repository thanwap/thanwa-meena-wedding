import { auth } from "@/auth"
import { SUPER_ADMIN_ROLE } from "@/lib/admin-roles"
import { adminGetPreweddingPhotos } from "./actions"
import { PreweddingManager } from "./prewedding-manager"

export const dynamic = "force-dynamic"

export default async function PreweddingAdminPage() {
  const [photos, session] = await Promise.all([adminGetPreweddingPhotos(), auth()])
  return <PreweddingManager initialPhotos={photos} isSuperAdmin={session?.role === SUPER_ADMIN_ROLE} />
}
