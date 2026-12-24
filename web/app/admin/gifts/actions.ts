"use server"

import { adminFetch } from "@/lib/admin-fetch"

export type GiftType = "transfer" | "cash"

export interface GiftNoticeDto {
  id: string
  giver: string
  transferredAt: string
  amount: number | null
  hasSlip: boolean
  /** Signed, expires after ~5 minutes */
  slipUrl: string | null
  verified: boolean
  createdAt: string
  type: GiftType
  /** Name, address and phone as the guest typed them; null when not given */
  souvenirAddress: string | null
}

type Result<T = undefined> = { success: true; data: T } | { success: false; error: string }

async function errorFrom(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}))
  return body.error ?? `${fallback} (HTTP ${res.status})`
}

/** Whole-list figures for the cards, not just the page shown. */
export interface GiftNoticeSummary {
  verifiedCount: number
  verifiedTotal: number
  slipCount: number
  verifiedTransferTotal: number
  verifiedCashTotal: number
}

export interface GiftNoticePage {
  items: GiftNoticeDto[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  summary: GiftNoticeSummary
}

export async function getGiftNotices(page: number, pageSize: number): Promise<GiftNoticePage> {
  const res = await adminFetch(`/api/gift-notices?page=${page}&pageSize=${pageSize}`, { cache: "no-store" })
  if (!res.ok) throw new Error(`Failed to fetch gift notices: ${res.status}`)
  return res.json()
}

export async function updateGiftNotice(
  id: string,
  fields: { amount: number | null; verified: boolean; type?: GiftType },
): Promise<Result<GiftNoticeDto>> {
  const res = await adminFetch(`/api/gift-notices/${id}`, {
    method: "PATCH",
    body: JSON.stringify(fields),
  })
  if (!res.ok) return { success: false, error: await errorFrom(res, "Update failed") }
  return { success: true, data: await res.json() }
}

/** A gift the admin enters by hand: cash, or a transfer nobody sent a notice for. */
export async function createManualGift(fields: {
  giver: string
  amount: number
  type: GiftType
  transferredAt: string
  verified: boolean
}): Promise<Result<GiftNoticeDto>> {
  const res = await adminFetch("/api/gift-notices/manual", {
    method: "POST",
    body: JSON.stringify(fields),
  })
  if (!res.ok) return { success: false, error: await errorFrom(res, "Add failed") }
  return { success: true, data: await res.json() }
}

export async function deleteGiftNotice(id: string): Promise<Result> {
  const res = await adminFetch(`/api/gift-notices/${id}`, { method: "DELETE" })
  if (!res.ok) return { success: false, error: await errorFrom(res, "Delete failed") }
  return { success: true, data: undefined }
}

export async function deleteAllSlips(): Promise<Result<number>> {
  const res = await adminFetch("/api/gift-notices/slips", { method: "DELETE" })
  if (!res.ok) return { success: false, error: await errorFrom(res, "Delete failed") }
  const body = await res.json()
  return { success: true, data: body.deleted }
}
