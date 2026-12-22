import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TableSearch } from "@/app/table/table-search"
import { NavMenu } from "@/components/nav-menu"

vi.mock("@/app/table/actions", () => ({ searchTable: vi.fn() }))

import { searchTable } from "@/app/table/actions"
const mockSearch = vi.mocked(searchTable)

const guests = ["จอย", "จอย (ผู้ติดตามคนที่ 1)", "สมชาย"]
const hit = (guestName: string, tableName = "5") => ({ guestName, table: { tableName, guests } })

async function type(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } })
  await act(() => vi.advanceTimersByTimeAsync(600))
}

beforeEach(() => {
  vi.useFakeTimers()
  mockSearch.mockReset()
})
afterEach(() => vi.useRealTimers())

describe("TableSearch", () => {
  it("ignores an answer that arrives after the box is cleared", async () => {
    let answer!: (v: Awaited<ReturnType<typeof searchTable>>) => void
    mockSearch.mockReturnValue(new Promise((r) => { answer = r }))
    render(<TableSearch />)
    await type("สมชาย")
    await type("")
    await act(async () => answer({ results: [hit("สมชาย")] }))
    expect(screen.queryByText("ผู้ร่วมโต๊ะ")).toBeNull()
    expect(screen.queryByText("กำลังค้นหา...")).toBeNull()
  })

  it("shows one card per table when several of a party match", async () => {
    mockSearch.mockResolvedValue({ results: [hit("จอย"), hit("จอย (ผู้ติดตามคนที่ 1)")] })
    render(<TableSearch />)
    await type("จอย")
    expect(screen.getAllByText("โต๊ะ 5")).toHaveLength(1)
    expect(screen.getByText("● จอย")).toBeInTheDocument()
    expect(screen.getByText("● จอย (ผู้ติดตามคนที่ 1)")).toBeInTheDocument()
    expect(screen.getByText("สมชาย")).toBeInTheDocument()
  })

  it("does not repeat โต๊ะ when the table name already starts with it", async () => {
    mockSearch.mockResolvedValue({ results: [hit("สมชาย", "โต๊ะเพื่อนเจ้าสาว")] })
    render(<TableSearch />)
    await type("สมชาย")
    expect(screen.getByText("โต๊ะเพื่อนเจ้าสาว")).toBeInTheDocument()
  })

  it("shows the table's zone and how to get there", async () => {
    mockSearch.mockResolvedValue({
      results: [{ guestName: "สมชาย", table: { tableName: "5", guests, zoneName: "A", zoneDirections: "ซ้ายมือของเวที" } }],
    })
    render(<TableSearch />)
    await type("สมชาย")
    expect(screen.getByText("โต๊ะ 5 · โซน A")).toBeInTheDocument()
    expect(screen.getByText("ซ้ายมือของเวที")).toBeInTheDocument()
  })

  it("says who to ask when nobody matches or the guest has no table", async () => {
    mockSearch.mockResolvedValueOnce({ results: [] })
    render(<TableSearch />)
    await type("ไม่มีคนนี้")
    expect(screen.getByText(/ชื่อคนที่ลงทะเบียนให้/)).toBeInTheDocument()
    expect(screen.getByText(/ติดต่อผู้ดูแลโต๊ะ/)).toBeInTheDocument()
    mockSearch.mockResolvedValueOnce({ results: [{ guestName: "สมชาย", table: null }] })
    await type("สมชาย")
    expect(screen.getByText("ยังไม่ได้จัดโต๊ะ กรุณาติดต่อผู้ดูแลโต๊ะ")).toBeInTheDocument()
  })

  it("searches a single digit as a table number, but not a single letter", async () => {
    mockSearch.mockResolvedValue({ results: [{ guestName: null, table: { tableName: "5. เพื่อนพ่อ", guests } }] })
    render(<TableSearch />)
    await type("ก")
    expect(mockSearch).not.toHaveBeenCalled()
    await type("5")
    expect(screen.getByText("โต๊ะ 5. เพื่อนพ่อ")).toBeInTheDocument()
    expect(screen.getByText("สมชาย")).toBeInTheDocument()
  })

  it("shows one card when both a guest and their table match", async () => {
    mockSearch.mockResolvedValue({ results: [hit("จอย"), { ...hit(""), guestName: null }] })
    render(<TableSearch />)
    await type("จอย")
    expect(screen.getAllByText("โต๊ะ 5")).toHaveLength(1)
    expect(screen.getByText("● จอย")).toBeInTheDocument()
  })

  it("says so when a table has nobody yet", async () => {
    mockSearch.mockResolvedValue({ results: [{ guestName: null, table: { tableName: "16. เสริม 1", guests: [] } }] })
    render(<TableSearch />)
    await type("เสริม")
    expect(screen.getByText("ยังไม่มีแขกโต๊ะนี้")).toBeInTheDocument()
  })

  it("shows an error instead of crashing when the request itself fails", async () => {
    mockSearch.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<TableSearch />)
    await type("สมชาย")
    expect(screen.getByText(/ไม่สามารถเชื่อมต่อ/)).toBeInTheDocument()
  })
})

describe("NavMenu", () => {
  it("links to /table from the desktop bar and the mobile drawer", () => {
    const { container } = render(<NavMenu />)
    expect(container.querySelectorAll('a[href="/table"]')).toHaveLength(2)
  })
})
