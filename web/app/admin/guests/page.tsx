import { auth } from "@/auth"
import { getSeatingOverview } from "../seating/actions"
import { getGuests } from "./actions"
import { GuestsClient } from "./guests-client"

export const dynamic = "force-dynamic"

export default async function GuestsPage() {
  const [guests, overview, session] = await Promise.all([
    getGuests(),
    getSeatingOverview(),
    auth(),
  ])
  const tables = overview.tables.map((t) => ({ id: t.id, name: t.name, capacity: t.capacity }))
  return (
    <GuestsClient
      initialGuests={guests}
      tables={tables}
      isSuperAdmin={session?.role === "super_admin"}
    />
  )
}
