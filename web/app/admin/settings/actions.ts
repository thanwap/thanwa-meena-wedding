"use server"

import { revalidatePath } from "next/cache"
import { adminFetch } from "@/lib/admin-fetch"
import { DEFAULT_SIDE_COLORS, type SideColors } from "@/lib/side-colors"

export async function getSideColors(): Promise<SideColors> {
  const res = await adminFetch("/api/settings/side-colors", { cache: "no-store" })
  // Colours are decoration: never break a page because they could not load.
  if (!res.ok) return DEFAULT_SIDE_COLORS
  return res.json()
}

export async function updateSideColors(colors: SideColors): Promise<SideColors> {
  const res = await adminFetch("/api/settings/side-colors", {
    method: "PUT",
    body: JSON.stringify(colors),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Failed to save colours: ${res.status}`)
  }
  revalidatePath("/admin/settings")
  revalidatePath("/admin/seating")
  revalidatePath("/admin/rsvps")
  return res.json()
}
