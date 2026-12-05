import { describe, it, expect } from "vitest"
import {
  guestDisplayName,
  guestSubtitle,
  guestTableName,
  matchesGuestSearch,
} from "../app/admin/seating/lib/guest-name"
import {
  filterGuests,
  guestStats,
  partiesOf,
  tableSeatsLeft,
  type GuestListItem,
} from "../app/admin/guests/lib/guest-list"

const guest = (over: Partial<GuestListItem>): GuestListItem => ({
  id: 1,
  rsvpId: 10,
  tableId: null,
  name: "จอย",
  label: null,
  sortOrder: 1,
  rsvpName: "จอย",
  rsvpStatus: "pending",
  dietary: null,
  tableName: null,
  ...over,
})

describe("guest name helpers", () => {
  it("shows the label when set, else the generated name", () => {
    expect(guestDisplayName(guest({}))).toBe("จอย")
    expect(guestDisplayName(guest({ name: "จอย (ผู้ติดตามคนที่ 1)", label: "พี่อ้อม" }))).toBe("พี่อ้อม")
    expect(guestDisplayName(guest({ label: "  " }))).toBe("จอย")
  })

  it("subtitle keeps whose companion it is", () => {
    expect(guestSubtitle(guest({ name: "จอย (ผู้ติดตามคนที่ 1)", label: "พี่อ้อม" }))).toBe(
      "จอย (ผู้ติดตามคนที่ 1)",
    )
    expect(guestSubtitle(guest({ name: "จอย (ผู้ติดตามคนที่ 1)" }))).toBe("จอย")
    expect(guestSubtitle(guest({}))).toBeNull()
  })

  it("table name says whose companion a labelled guest is", () => {
    const companion = guest({ name: "aaaa (ผู้ติดตามคนที่ 1)", rsvpName: "aaaa", sortOrder: 2 })
    expect(guestTableName({ ...companion, label: "test123" })).toBe("test123 (ผู้ติดตามของ aaaa)")
    expect(guestTableName(companion)).toBe("aaaa (ผู้ติดตามคนที่ 1)")
    expect(guestTableName(guest({ label: "พี่จอย" }))).toBe("พี่จอย")
  })

  it("search matches name, label and party, case-insensitive", () => {
    const g = guest({ name: "Joy (ผู้ติดตามคนที่ 1)", label: "พี่อ้อม", rsvpName: "Joy" })
    expect(matchesGuestSearch(g, "อ้อม")).toBe(true)
    expect(matchesGuestSearch(g, "joy")).toBe(true)
    expect(matchesGuestSearch(g, "ติดตาม")).toBe(true)
    expect(matchesGuestSearch(g, "ต่าย")).toBe(false)
    expect(matchesGuestSearch(g, "  ")).toBe(true)
  })
})

describe("guest list", () => {
  const list = [
    guest({ id: 1, tableId: 5, tableName: "A" }),
    guest({ id: 2, rsvpId: 11, rsvpName: "ต่าย", name: "ต่าย" }),
    guest({ id: 3, rsvpId: 11, rsvpName: "ต่าย", name: "ต่าย (ผู้ติดตามคนที่ 1)", tableId: 6, tableName: "B" }),
  ]

  it("filters by table, unassigned and search together", () => {
    expect(filterGuests(list, { search: "", table: "all" }).map((g) => g.id)).toEqual([1, 2, 3])
    expect(filterGuests(list, { search: "", table: "unassigned" }).map((g) => g.id)).toEqual([2])
    expect(filterGuests(list, { search: "", table: 6 }).map((g) => g.id)).toEqual([3])
    expect(filterGuests(list, { search: "ต่าย", table: "all" }).map((g) => g.id)).toEqual([2, 3])
  })

  it("counts total, seated and unassigned", () => {
    expect(guestStats(list)).toEqual({ total: 3, seated: 2, unassigned: 1 })
  })

  it("lists each party once, sorted by name", () => {
    expect(partiesOf(list)).toEqual([
      { rsvpId: 10, rsvpName: "จอย", size: 1 },
      { rsvpId: 11, rsvpName: "ต่าย", size: 2 },
    ])
  })

  it("seats left ignores guests that are being moved", () => {
    const table = { id: 5, capacity: 2 }
    expect(tableSeatsLeft(table, list, [])).toBe(1)
    expect(tableSeatsLeft(table, list, [1])).toBe(2)
  })
})
