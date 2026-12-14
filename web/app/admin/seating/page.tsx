import { auth } from "@/auth"
import { getSeatingOverview } from "./actions"
import { SeatingClient } from "./components/seating-client"
import { getSideColors } from "../settings/actions"

export const dynamic = "force-dynamic"

export default async function SeatingPage() {
  const [data, session, sideColors] = await Promise.all([getSeatingOverview(), auth(), getSideColors()])
  return (
    <SeatingClient
      initialData={data}
      sideColors={sideColors}
      isSuperAdmin={session?.role === "super_admin"}
    />
  )
}
