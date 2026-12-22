import { auth } from "@/auth"
import { SUPER_ADMIN_ROLE } from "@/lib/admin-roles"
import { getZones } from "./actions"
import { ZonesClient } from "./zones-client"

export const dynamic = "force-dynamic"

export default async function ZonesPage() {
  const [zones, session] = await Promise.all([getZones(), auth()])
  return <ZonesClient zones={zones} isSuperAdmin={session?.role === SUPER_ADMIN_ROLE} />
}
