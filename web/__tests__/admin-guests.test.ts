import { describe, it, expect } from "vitest"
import {
  guestDisplayName,
  guestSubtitle,
  guestTableName,
  matchesGuestSearch,
  sortByParty,
} from "../app/admin/seating/lib/guest-name"
import {
  guestsQuery,
  parseTableFilter,
  seatsLeft,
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
  partySize: 1,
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
    expect(guestTableName(guest({ label: "พี่จอย" }))).toBe("พี่จอย (จอย)")
  })

  it("table name keeps the RSVP name next to the owner's real name", () => {
    expect(guestTableName(guest({ label: "จอยลดา ใจดี" }))).toBe("จอยลดา ใจดี (จอย)")
    expect(guestTableName(guest({ label: " สมใจ " }))).toBe("สมใจ (จอย)")
    // Real name already contains the RSVP name: no redundant parens
    expect(guestTableName(guest({ label: "จอย สมใจ" }))).toBe("จอย สมใจ")
    expect(guestTableName(guest({ label: "จอย" }))).toBe("จอย")
    expect(
      guestTableName(guest({ name: "Joy", rsvpName: "Joy", label: "joy smith" })),
    ).toBe("joy smith")
    expect(guestTableName(guest({ label: "  " }))).toBe("จอย")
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

describe("sortByParty", () => {
  it("groups by party, owner then companions, without changing the input", () => {
    const list = [
      guest({ id: 1, rsvpId: 11, sortOrder: 1 }),
      guest({ id: 2, rsvpId: 10, sortOrder: 2 }),
      guest({ id: 3, rsvpId: 11, sortOrder: 2 }),
      guest({ id: 4, rsvpId: 10, sortOrder: 1 }),
    ]
    expect(sortByParty(list).map((g) => g.id)).toEqual([4, 2, 1, 3])
    expect(list.map((g) => g.id)).toEqual([1, 2, 3, 4])
  })
})

describe("guest list", () => {
  it("seats left adds back the guests being moved off that table", () => {
    const table = { id: 5, name: "A", capacity: 4, seated: 3 }
    expect(seatsLeft(table, [])).toBe(1)
    expect(seatsLeft(table, [{ tableId: 5 }, { tableId: 5 }])).toBe(3)
    expect(seatsLeft(table, [{ tableId: 6 }, { tableId: null }])).toBe(1)
  })

  it("parses the table filter from the URL", () => {
    expect(parseTableFilter(undefined)).toBe("all")
    expect(parseTableFilter("unassigned")).toBe("unassigned")
    expect(parseTableFilter("12")).toBe(12)
    expect(parseTableFilter("abc")).toBe("all")
  })

  it("builds the API query, leaving out defaults", () => {
    expect(guestsQuery({ page: 1, pageSize: 20, search: "", table: "all" })).toBe("page=1&pageSize=20")
    expect(guestsQuery({ page: 2, pageSize: 50, search: " อ้อม ", table: 7 })).toBe(
      "page=2&pageSize=50&search=%E0%B8%AD%E0%B9%89%E0%B8%AD%E0%B8%A1&table=7",
    )
    expect(guestsQuery({ page: 1, pageSize: 20, search: "", table: "unassigned" })).toBe(
      "page=1&pageSize=20&table=unassigned",
    )
  })
})
