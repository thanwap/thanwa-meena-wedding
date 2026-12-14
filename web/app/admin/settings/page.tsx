import { auth } from "@/auth"
import { getSideColors } from "./actions"
import { SettingsClient } from "./settings-client"

export const dynamic = "force-dynamic"

export default async function SettingsPage() {
  const [colors, session] = await Promise.all([getSideColors(), auth()])
  return <SettingsClient initialColors={colors} isSuperAdmin={session?.role === "super_admin"} />
}
