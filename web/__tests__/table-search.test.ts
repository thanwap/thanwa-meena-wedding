import { describe, expect, it } from "vitest"
import { guestMatchesSearch, tableMatchesSearch } from "@/app/admin/seating/lib/table-search"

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
