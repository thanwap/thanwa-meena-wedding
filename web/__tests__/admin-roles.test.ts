import { describe, expect, it } from "vitest"
import { isSuperAdminRoute } from "@/lib/admin-roles"
import { NAV_GROUPS } from "@/app/admin/_nav"

describe("isSuperAdminRoute", () => {
  it.each(["/admin/users", "/admin/gifts", "/admin/gifts/anything"])("blocks %s for viewers", (path) => {
    expect(isSuperAdminRoute(path)).toBe(true)
  })

  it.each(["/admin", "/admin/rsvps", "/admin/seating", "/admin/giftsx"])("allows %s", (path) => {
    expect(isSuperAdminRoute(path)).toBe(false)
  })

  it("hides the gifts page from the viewer nav", () => {
    const gifts = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.href === "/admin/gifts")
    expect(gifts?.superAdminOnly).toBe(true)
  })
})
