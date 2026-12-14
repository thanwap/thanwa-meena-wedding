import { describe, expect, it } from "vitest"
import { MIN_TINT_LIGHTNESS, sidesAtTable, tableBackground, tableTint } from "@/lib/side-colors"

function lightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255)
  return (Math.max(...c) + Math.min(...c)) / 2
}

const colors = { groom: "#dbeafe", bride: "#fce7f3" }

describe("tableTint", () => {
  it("keeps an already-light colour as is", () => {
    expect(tableTint("#DBEAFE")).toBe("#dbeafe")
  })

  it.each(["#1d4ed8", "#000000", "#ff0000", "#7c3aed"])("lifts dark %s to a readable pastel", (hex) => {
    expect(lightness(tableTint(hex))).toBeGreaterThanOrEqual(MIN_TINT_LIGHTNESS - 0.005)
  })

  it("keeps the hue of a dark colour", () => {
    const tint = tableTint("#ff0000")
    const n = parseInt(tint.slice(1), 16)
    expect((n >> 16) & 255).toBe(255) // still red-dominant
    expect(n & 255).toBeLessThan(255)
  })

  it("falls back to white for a malformed value", () => {
    expect(tableTint("blue")).toBe("#ffffff")
  })
})

describe("sidesAtTable", () => {
  it("lists each side once, groom first", () => {
    expect(
      sidesAtTable([{ rsvpSide: "bride" }, { rsvpSide: null }, { rsvpSide: "groom" }, { rsvpSide: "bride" }]),
    ).toEqual(["groom", "bride"])
  })
})

describe("tableBackground", () => {
  it("is undefined for an empty table or one without sides", () => {
    expect(tableBackground([], colors)).toBeUndefined()
    expect(tableBackground([{ rsvpSide: null }, {}], colors)).toBeUndefined()
  })

  it("uses one side's tint, ignoring untagged guests", () => {
    expect(tableBackground([{ rsvpSide: "bride" }, { rsvpSide: null }], colors)).toBe("#fce7f3")
  })

  it("splits groom left / bride right when both sides sit there", () => {
    expect(tableBackground([{ rsvpSide: "bride" }, { rsvpSide: "groom" }], colors)).toBe(
      "linear-gradient(90deg, #dbeafe 50%, #fce7f3 50%)",
    )
  })
})
