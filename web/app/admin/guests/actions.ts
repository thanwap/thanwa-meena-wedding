"use server"

import { revalidatePath } from "next/cache"
import { adminFetch } from "@/lib/admin-fetch"
import type { GuestListItem } from "./lib/guest-list"

// Mutations return the API's error instead of throwing: a thrown server-action
// error reaches the client in production as a bare digest.
export type ActionResult = { ok: true } | { ok: false; error: string }

async function toResult(res: Response, what: string): Promise<ActionResult> {
  if (res.ok) {
    revalidatePath("/admin/guests")
    revalidatePath("/admin/seating")
    revalidatePath("/admin/seating/manage")
    return { ok: true }
  }
  const body = (await res.json().catch(() => null)) as { error?: string } | null
  return { ok: false, error: body?.error ?? `Failed to ${what} (${res.status})` }
}

export async function getGuests(): Promise<GuestListItem[]> {
  const res = await adminFetch("/api/seating/guests", { cache: "no-store" })
  if (!res.ok) throw new Error(`Failed to fetch guests: ${res.status}`)
  return res.json()
}

/** Empty label clears it, so the generated name shows again. */
export async function setGuestLabel(id: number, label: string): Promise<ActionResult> {
  const res = await adminFetch(`/api/seating/guests/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ label }),
  })
  return toResult(res, "save the name")
}

export async function addGuest(rsvpId: number, label: string): Promise<ActionResult> {
  const res = await adminFetch("/api/seating/guests", {
    method: "POST",
    body: JSON.stringify({ rsvpId, label: label.trim() || null }),
  })
  return toResult(res, "add the guest")
}

export async function deleteGuest(id: number): Promise<ActionResult> {
  const res = await adminFetch(`/api/seating/guests/${id}`, { method: "DELETE" })
  return toResult(res, "remove the guest")
}

/** tableId null unassigns. */
export async function assignGuests(guestIds: number[], tableId: number | null): Promise<ActionResult> {
  const res = await adminFetch("/api/seating/guests/bulk-assign", {
    method: "POST",
    body: JSON.stringify({ guestIds, tableId }),
  })
  return toResult(res, tableId === null ? "unassign" : "move the guests")
}
