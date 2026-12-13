import { Suspense } from "react"
import { headers } from "next/headers"
import { after } from "next/server"
import { probeApi, requestId, timed } from "@/lib/timing"
import { auth } from "@/auth"
import { getStats, getRsvps } from "./actions"
import { RsvpsClient } from "./rsvps-table"

export const dynamic = "force-dynamic"

export default async function RsvpsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; search?: string; status?: string }>
}) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(50, Math.max(10, Number(params.pageSize) || 20))
  const search = params.search ?? ""
  const status = params.status ?? "all"

  const rid = requestId(await headers())
  const [stats, rsvpResult, session] = await timed(rid, "page data (all)", () =>
    Promise.all([
      timed(rid, "page getStats", () => getStats()),
      timed(rid, "page getRsvps", () => getRsvps(page, pageSize, search, status)),
      timed(rid, "page auth", () => auth()),
    ]),
  )
  after(() => probeApi(rid))

  return (
    <Suspense>
      <RsvpsClient
        initialStats={stats}
        initialRsvps={rsvpResult.items}
        page={page}
        pageSize={pageSize}
        totalPages={rsvpResult.totalPages}
        totalCount={rsvpResult.totalCount}
        search={search}
        statusFilter={status}
        isSuperAdmin={session?.role === "super_admin"}
      />
    </Suspense>
  )
}
