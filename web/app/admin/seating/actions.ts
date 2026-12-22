"use server"

import { revalidatePath } from "next/cache"
import { adminFetch } from "@/lib/admin-fetch"
import type {
  FloorElementDto,
  FloorElementInput,
  GuestDto,
  SeatingOverviewDto,
  WeddingTableDto,
} from "./types"

export async function getSeatingOverview(): Promise<SeatingOverviewDto> {
  const res = await adminFetch("/api/seating", { cache: "no-store" })
  if (!res.ok) throw new Error(`Failed to fetch seating overview: ${res.status}`)
  return res.json()
}

export async function createTable(data: {
  name: string
  capacity: number
  shape: string
}): Promise<WeddingTableDto> {
  const res = await adminFetch("/api/seating/tables", {
    method: "POST",
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`Failed to create table: ${res.status}`)
  revalidatePath("/admin/seating")
  return res.json()
}

export async function updateTable(
  id: number,
  // zoneId 0 takes the table out of its zone
  data: { name?: string; capacity?: number; shape?: string; zoneId?: number },
): Promise<WeddingTableDto> {
  const res = await adminFetch(`/api/seating/tables/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`Failed to update table: ${res.status}`)
  revalidatePath("/admin/seating")
  return res.json()
}

export async function updateTablePosition(
  id: number,
  positionX: number,
  positionY: number,
): Promise<void> {
  const res = await adminFetch(`/api/seating/tables/${id}/position`, {
    method: "PATCH",
    body: JSON.stringify({ positionX, positionY }),
  })
  if (!res.ok) throw new Error(`Failed to update table position: ${res.status}`)
}

export async function deleteTable(id: number): Promise<void> {
  const res = await adminFetch(`/api/seating/tables/${id}`, { method: "DELETE" })
  if (!res.ok) throw new Error(`Failed to delete table: ${res.status}`)
  revalidatePath("/admin/seating")
}

export type UpdateGuestResult =
  | { ok: true; guest: GuestDto }
  | { ok: false; error: string }

// Returns the API's error instead of throwing: a thrown server-action error
// reaches the client in production as a bare digest, hiding why it failed.
export async function updateGuest(
  id: number,
  data: { name?: string; tableId?: number },
): Promise<UpdateGuestResult> {
  const res = await adminFetch(`/api/seating/guests/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    return { ok: false, error: body?.error ?? `Failed to update guest (${res.status})` }
  }
  return { ok: true, guest: await res.json() }
}

export async function unassignGuest(id: number): Promise<void> {
  const res = await adminFetch(`/api/seating/guests/${id}/unassign`, { method: "PATCH" })
  if (!res.ok) throw new Error(`Failed to unassign guest: ${res.status}`)
}

export async function createElement(
  data: FloorElementInput & { positionX?: number; positionY?: number },
): Promise<FloorElementDto> {
  const res = await adminFetch("/api/seating/elements", {
    method: "POST",
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`Failed to create element: ${res.status}`)
  revalidatePath("/admin/seating")
  return res.json()
}

export async function updateElement(
  id: number,
  data: Partial<FloorElementInput>,
): Promise<FloorElementDto> {
  const res = await adminFetch(`/api/seating/elements/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`Failed to update element: ${res.status}`)
  revalidatePath("/admin/seating")
  return res.json()
}

export async function updateElementPosition(
  id: number,
  positionX: number,
  positionY: number,
): Promise<void> {
  const res = await adminFetch(`/api/seating/elements/${id}/position`, {
    method: "PATCH",
    body: JSON.stringify({ positionX, positionY }),
  })
  if (!res.ok) throw new Error(`Failed to update element position: ${res.status}`)
}

export async function deleteElement(id: number): Promise<void> {
  const res = await adminFetch(`/api/seating/elements/${id}`, { method: "DELETE" })
  if (!res.ok) throw new Error(`Failed to delete element: ${res.status}`)
  revalidatePath("/admin/seating")
}
