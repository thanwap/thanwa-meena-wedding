import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/admin/gifts",
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/app/admin/gifts/actions", () => ({
  createManualGift: vi.fn(),
  deleteAllSlips: vi.fn(),
  deleteGiftNotice: vi.fn(),
  updateGiftNotice: vi.fn(),
}))
vi.mock("@/components/admin/page-header", () => ({ PageHeader: () => null }))

import { GiftsTable } from "@/app/admin/gifts/gifts-table"
import type { GiftNoticeDto } from "@/app/admin/gifts/actions"

const notice = (id: string, giver: string, souvenirAddress: string | null): GiftNoticeDto => ({
  id,
  giver,
  souvenirAddress,
  transferredAt: "2026-12-26T07:32:00Z",
  createdAt: "2026-12-26T07:33:00Z",
  amount: null,
  hasSlip: false,
  slipUrl: null,
  verified: false,
  type: "transfer",
})

describe("GiftsTable souvenir address", () => {
  it("opens and copies the address, only for givers who left one", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    const address = "คุณแนน\n99/1 ชลบุรี 20150"
    render(
      <GiftsTable
        data={{
          items: [notice("1", "แนน", address), notice("2", "ต้อม", null)],
          totalCount: 2,
          page: 1,
          pageSize: 20,
          totalPages: 1,
          summary: { verifiedCount: 0, verifiedTotal: 0, slipCount: 0, verifiedTransferTotal: 0, verifiedCashTotal: 0 },
        }}
      />,
    )
    expect(screen.queryByRole("button", { name: "Souvenir address: ต้อม" })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Souvenir address: แนน" }))
    expect(await screen.findByText(/99\/1 ชลบุรี 20150/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /Copy address/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(address))
  })
})
