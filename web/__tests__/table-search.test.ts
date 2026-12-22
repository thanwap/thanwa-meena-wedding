import { describe, expect, it } from "vitest"
import { guestMatchesSearch, nextTableMatch, tableMatchesSearch } from "@/app/admin/seating/lib/table-search"

describe("tableMatchesSearch", () => {
  it("matches nothing for an empty or blank query", () => {
    expect(tableMatchesSearch("Table 1", "")).toBe(false)
    expect(tableMatchesSearch("Table 1", "   ")).toBe(false)
  })

  it("ignores case and surrounding spaces", () => {
    expect(tableMatchesSearch("VIP Family", "  vip ")).toBe(true)
  })

  it("matches part of the name", () => {
    expect(tableMatchesSearch("Table 5", "5")).toBe(true)
    expect(tableMatchesSearch("Table 15", "5")).toBe(true)
    expect(tableMatchesSearch("Table 7", "5")).toBe(false)
  })

  it("matches Thai names", () => {
    expect(tableMatchesSearch("โต๊ะเพื่อนมหาลัย", "เพื่อน")).toBe(true)
    expect(tableMatchesSearch("โต๊ะครอบครัว", "เพื่อน")).toBe(false)
  })
})

describe("guestMatchesSearch", () => {
  const joy = { name: "จอย (ผู้ติดตามคนที่ 1)", label: "สมชาย ใจดี" }

  it("matches nobody for an empty or blank query", () => {
    expect(guestMatchesSearch(joy, "")).toBe(false)
    expect(guestMatchesSearch(joy, "  ")).toBe(false)
  })

  it("matches the guest name or label", () => {
    expect(guestMatchesSearch(joy, "จอย")).toBe(true)
    expect(guestMatchesSearch(joy, "สมชาย")).toBe(true)
    expect(guestMatchesSearch({ name: "Alice Smith", label: null }, " alice ")).toBe(true)
    expect(guestMatchesSearch({ name: "Alice Smith", label: null }, "bob")).toBe(false)
  })
})

describe("nextTableMatch", () => {
  const matches = [
    { id: 1, name: "Table 10" },
    { id: 2, name: "Table 2" },
    { id: 3, name: "Table 1" },
  ]

  it("starts at the first table in natural name order", () => {
    expect(nextTableMatch(matches, null)?.id).toBe(3)
  })

  it("steps through the matches and wraps around", () => {
    expect(nextTableMatch(matches, 3)?.id).toBe(2)
    expect(nextTableMatch(matches, 2)?.id).toBe(1)
    expect(nextTableMatch(matches, 1)?.id).toBe(3)
  })

  it("starts over when the current table no longer matches", () => {
    expect(nextTableMatch(matches, 99)?.id).toBe(3)
  })

  it("returns null when nothing matches", () => {
    expect(nextTableMatch([], null)).toBeNull()
  })
})
