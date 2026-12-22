"use server"

import { revalidatePath } from "next/cache"
import { adminFetch } from "@/lib/admin-fetch"
import type { ZoneDto } from "./types"

// Mutations return the API's error instead of throwing: a thrown server-action
// error reaches the client in production as a bare digest.
export type ZoneActionResult = { ok: true } | { ok: false; error: string }

async function toResult(res: Response, what: string): Promise<ZoneActionResult> {
  if (res.ok) {
    revalidatePath("/admin/zones")
    revalidatePath("/admin/seating")
    revalidatePath("/admin/seating/manage")
    revalidatePath("/admin/guests")
    return { ok: true }
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return { ok: false, error: body?.error ?? `Failed to ${what} (${res.status})` }
}

export async function getZones(): Promise<ZoneDto[]> {
  const res = await adminFetch("/api/zones", { cache: "no-store" })
  if (!res.ok) throw new Error(`Failed to fetch zones: ${res.status}`)
  return res.json()
}

/** id null adds a new zone. */
export async function saveZone(
  id: number | null,
  data: { name: string; directions: string },
): Promise<ZoneActionResult> {
  const res = await adminFetch(id === null ? "/api/zones" : `/api/zones/${id}`, {
    method: id === null ? "POST" : "PUT",
    body: JSON.stringify(data),
  })
  return toResult(res, "save the zone")
}

export async function deleteZone(id: number): Promise<ZoneActionResult> {
  const res = await adminFetch(`/api/zones/${id}`, { method: "DELETE" })
  return toResult(res, "delete the zone")
}

/** zoneId null takes the tables out of their zone. */
export async function setTablesZone(
  tableIds: number[],
  zoneId: number | null,
): Promise<ZoneActionResult> {
  const res = await adminFetch("/api/seating/tables/bulk-zone", {
    method: "POST",
    body: JSON.stringify({ tableIds, zoneId }),
  })
  return toResult(res, "set the zone")
}
