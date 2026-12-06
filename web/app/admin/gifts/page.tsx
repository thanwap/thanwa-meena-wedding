import { getGiftNotices } from "./actions"
import { GiftsTable } from "./gifts-table"

export const dynamic = "force-dynamic"

export default async function GiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string }>
}) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(50, Math.max(10, Number(params.pageSize) || 20))
  const data = await getGiftNotices(page, pageSize)
  return <GiftsTable data={data} />
}
