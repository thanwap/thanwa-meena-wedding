import { auth } from "@/auth"
import { getGuests } from "./actions"
import { GuestsClient } from "./guests-client"
import { parseTableFilter } from "./lib/guest-list"

export const dynamic = "force-dynamic"

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; search?: string; table?: string }>
}) {
  const params = await searchParams
  const query = {
    page: Math.max(1, Number(params.page) || 1),
    pageSize: Math.min(50, Math.max(10, Number(params.pageSize) || 20)),
    search: params.search ?? "",
    table: parseTableFilter(params.table),
  }
  const [data, session] = await Promise.all([getGuests(query), auth()])
  return (
    <GuestsClient
      data={data}
      search={query.search}
      table={query.table}
      isSuperAdmin={session?.role === "super_admin"}
    />
  )
}
