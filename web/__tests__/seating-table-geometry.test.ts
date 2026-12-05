import { describe, it, expect } from "vitest"
import {
  alignTables,
  clampGroupDelta,
  distributeTables,
  gridTables,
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

describe("alignTables", () => {
  // circle 256×256, rect 320×160
  const tables = [circle(1, 100, 300), rect(2, 500, 50), circle(3, 0, 0)]
  const ids = new Set([1, 2])

  it("aligns left edges to the left-most table, X only", () => {
    const m = alignTables(tables, ids, "left")
    expect(m.get(1)).toEqual({ x: 100, y: 300 })
    expect(m.get(2)).toEqual({ x: 100, y: 50 })
    expect(m.has(3)).toBe(false)
  })

  it("aligns right edges", () => {
    // right edges: 356, 820 → 820
    const m = alignTables(tables, ids, "right")
    expect(m.get(1)).toEqual({ x: 564, y: 300 })
    expect(m.get(2)).toEqual({ x: 500, y: 50 })
  })

  it("aligns horizontal centers to the middle of the selection", () => {
    // span 100..820 → center 460
    const m = alignTables(tables, ids, "center")
    expect(m.get(1)).toEqual({ x: 332, y: 300 })
    expect(m.get(2)).toEqual({ x: 300, y: 50 })
  })

  it("aligns top, middle and bottom, Y only", () => {
    expect(alignTables(tables, ids, "top").get(1)).toEqual({ x: 100, y: 50 })
    // bottoms: 556, 210 → 556
    expect(alignTables(tables, ids, "bottom").get(2)).toEqual({ x: 500, y: 396 })
    // span 50..556 → middle 303
    const m = alignTables(tables, ids, "middle")
    expect(m.get(1)).toEqual({ x: 100, y: 175 })
    expect(m.get(2)).toEqual({ x: 500, y: 223 })
  })
})

describe("distributeTables", () => {
  it("keeps the ends and spaces the middle tables with equal gaps", () => {
    // widths 256 each; span 0..1256, sum 768 → gap 244
    const tables = [circle(1, 0, 10), circle(2, 1000, 20), circle(3, 300, 30)]
    const m = distributeTables(tables, new Set([1, 2, 3]), "x")
    expect(m.get(1)).toEqual({ x: 0, y: 10 })
    expect(m.get(3)).toEqual({ x: 500, y: 30 })
    expect(m.get(2)).toEqual({ x: 1000, y: 20 })
  })

  it("handles mixed shapes vertically", () => {
    // heights 160, 256, 160; span 0..1160, sum 576 → gap 292
    const tables = [rect(1, 0, 0), circle(2, 0, 100), rect(3, 0, 1000)]
    const m = distributeTables(tables, new Set([1, 2, 3]), "y")
    expect(m.get(2)).toEqual({ x: 0, y: 452 })
    expect(m.get(3)).toEqual({ x: 0, y: 1000 })
  })

  it("does nothing with fewer than 3 tables", () => {
    expect(distributeTables([circle(1, 0, 0), circle(2, 900, 0)], new Set([1, 2]), "x").size).toBe(0)
  })
})

describe("gridTables", () => {
  it("lays tables out in ceil(sqrt(n)) columns from the top-left, in reading order", () => {
    const tables = [
      circle(1, 900, 120),
      circle(2, 100, 100),
      circle(3, 500, 900),
      circle(4, 400, 110),
    ]
    // origin (100, 100), 2 columns, cell 256 + gap 64 = 320
    // by Y: 2,4,1,3 → rows [2,4] and [1,3], each row then ordered by X → [3,1]
    const m = gridTables(tables, new Set([1, 2, 3, 4]))
    expect(m.get(2)).toEqual({ x: 100, y: 100 })
    expect(m.get(4)).toEqual({ x: 420, y: 100 })
    expect(m.get(1)).toEqual({ x: 420, y: 420 })
    expect(m.get(3)).toEqual({ x: 100, y: 420 })
  })

  it("centres smaller tables in cells sized to the largest", () => {
    // cell 320×256; circle centred: x offset (320-256)/2 = 32; rect y offset 48
    const m = gridTables([rect(1, 0, 0), circle(2, 10, 5)], new Set([1, 2]))
    expect(m.get(1)).toEqual({ x: 0, y: 48 })
    expect(m.get(2)).toEqual({ x: 416, y: 0 })
  })
})
