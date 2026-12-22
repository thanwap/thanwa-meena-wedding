import { describe, expect, it } from "vitest"
import { tableLabel } from "@/app/admin/guests/lib/guest-list"
import { zoneTitle } from "@/lib/zone"

describe("zone names", () => {
  it("adds โซน unless the name already starts with it", () => {
    expect(zoneTitle("A")).toBe("โซน A")
    expect(zoneTitle("โซนริมสระ")).toBe("โซนริมสระ")
    expect(zoneTitle("Zone B")).toBe("Zone B")
  })

  it("adds the zone to a table's label only when it has one", () => {
    expect(tableLabel({ name: "5", zoneName: "A" })).toBe("5 · โซน A")
    expect(tableLabel({ name: "5", zoneName: null })).toBe("5")
  })
})
