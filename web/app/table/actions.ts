"use server"

import { apiFetch } from "@/lib/api"
import { canSearchTable } from "@/lib/table-query"

interface TableSearchResult {
  tableName: string
  guests: string[]
  zoneName?: string | null
  zoneDirections?: string | null
}

interface GuestSearchResult {
  /** null when the search matched the table itself */
  guestName: string | null
  table: TableSearchResult | null
}

export async function searchTable(
  name: string,
): Promise<{ results: GuestSearchResult[] } | { error: string }> {
  const trimmed = name.trim()
  if (!canSearchTable(trimmed)) {
    return { error: "กรุณาพิมพ์อย่างน้อย 2 ตัวอักษร หรือเลขโต๊ะ" }
  }

  try {
    const res = await apiFetch(
      `/api/table/search?name=${encodeURIComponent(trimmed)}`,
      { cache: "no-store" },
      { guest: true },
    )

    if (res.status === 429) {
      return { error: "มีคนค้นหาพร้อมกันเยอะ กรุณารอสักครู่แล้วลองใหม่" }
    }

    if (!res.ok) {
      const body = await res.json().catch(() => null)
      return { error: body?.error ?? "เกิดข้อผิดพลาด กรุณาลองใหม่" }
    }

    const results: GuestSearchResult[] = await res.json()
    return { results }
  } catch {
    return { error: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่" }
  }
}
