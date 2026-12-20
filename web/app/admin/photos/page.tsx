import { auth } from "@/auth"
import { SUPER_ADMIN_ROLE } from "@/lib/admin-roles"
import { PhotosClient } from "./photos-client"

export const dynamic = "force-dynamic"

export default async function AdminPhotosPage() {
  const session = await auth()
  return <PhotosClient isSuperAdmin={session?.role === SUPER_ADMIN_ROLE} />
}
