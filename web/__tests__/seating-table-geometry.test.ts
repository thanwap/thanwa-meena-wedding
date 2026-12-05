import { describe, it, expect } from "vitest"
import {
  clampGroupDelta,
  moveTables,
  rectFromPoints,
  tableSize,
  tablesInRect,
} from "../app/admin/seating/lib/table-geometry"

const circle = (id: number, x: number, y: number) =>
  ({ id, shape: "circle" as const, positionX: x, positionY: y })
const rect = (id: number, x: number, y: number) =>
  ({ id, shape: "rectangle" as const, positionX: x, positionY: y })

describe("tableSize", () => {
  it("matches the rendered table footprint", () => {
    expect(tableSize("circle")).toEqual({ width: 256, height: 256 })
    expect(tableSize("rectangle")).toEqual({ width: 320, height: 160 })
  })
})

describe("rectFromPoints", () => {
  it("normalises any drag direction", () => {
    expect(rectFromPoints({ x: 300, y: 50 }, { x: 100, y: 200 })).toEqual({
      x: 100,
      y: 50,
      width: 200,
      height: 150,
    })
  })
})

describe("tablesInRect", () => {
  const tables = [circle(1, 0, 0), rect(2, 1000, 0), circle(3, 0, 1000)]

  it("selects tables the box touches, even partially", () => {
    // Box overlaps only the bottom-right corner of table 1 (0..256)
    expect(tablesInRect(tables, { x: 200, y: 200, width: 100, height: 100 })).toEqual([1])
  })

  it("selects several tables", () => {
    expect(
      tablesInRect(tables, { x: 100, y: 0, width: 1000, height: 100 }),
    ).toEqual([1, 2])
  })

  it("ignores tables just outside the box", () => {
    expect(tablesInRect(tables, { x: 256, y: 0, width: 100, height: 100 })).toEqual([])
  })
})

describe("clampGroupDelta / moveTables", () => {
  const tables = [circle(1, 100, 300), rect(2, 500, 50), circle(3, 0, 0)]
  const ids = new Set([1, 2])

  it("moves every selected table by the same amount", () => {
    const moved = moveTables(tables, ids, 40.4, 10.6)
    expect(moved.get(1)).toEqual({ x: 140, y: 311 })
    expect(moved.get(2)).toEqual({ x: 540, y: 61 })
    expect(moved.has(3)).toBe(false)
  })

  it("stops the whole group at the left/top edge, keeping its shape", () => {
    expect(clampGroupDelta(tables, ids, -300, -200)).toEqual({ dx: -100, dy: -50 })
    const moved = moveTables(tables, ids, -300, -200)
    expect(moved.get(1)).toEqual({ x: 0, y: 250 })
    expect(moved.get(2)).toEqual({ x: 400, y: 0 })
  })
})
