import type { WeddingTableDto } from "../types"

type Positioned = Pick<WeddingTableDto, "id" | "shape" | "positionX" | "positionY">

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Table footprint in canvas units — matches droppable-table.tsx (h-64 w-64 / h-40 w-80). */
export function tableSize(shape: WeddingTableDto["shape"]) {
  return shape === "circle"
    ? { width: 256, height: 256 }
    : { width: 320, height: 160 }
}

/** Rect spanning two corner points, in any drag direction. */
export function rectFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

/** Ids of tables whose footprint touches the rect. */
export function tablesInRect(tables: Positioned[], rect: Rect): number[] {
  return tables
    .filter((t) => {
      const { width, height } = tableSize(t.shape)
      return (
        t.positionX < rect.x + rect.width &&
        t.positionX + width > rect.x &&
        t.positionY < rect.y + rect.height &&
        t.positionY + height > rect.y
      )
    })
    .map((t) => t.id)
}

/**
 * Clamp a group move so the left-/top-most table stops at 0 and the group
 * keeps its shape (instead of each table clamping on its own).
 */
export function clampGroupDelta(
  tables: Positioned[],
  ids: ReadonlySet<number>,
  dx: number,
  dy: number,
) {
  const group = tables.filter((t) => ids.has(t.id))
  if (group.length === 0) return { dx, dy }
  const minX = Math.min(...group.map((t) => t.positionX))
  const minY = Math.min(...group.map((t) => t.positionY))
  return { dx: Math.max(dx, -minX), dy: Math.max(dy, -minY) }
}

/** New rounded positions for the tables in `ids`, moved together by (dx, dy). */
export function moveTables(
  tables: Positioned[],
  ids: ReadonlySet<number>,
  dx: number,
  dy: number,
): Map<number, { x: number; y: number }> {
  const d = clampGroupDelta(tables, ids, dx, dy)
  const moved = new Map<number, { x: number; y: number }>()
  for (const t of tables) {
    if (!ids.has(t.id)) continue
    moved.set(t.id, {
      x: Math.max(0, Math.round(t.positionX + d.dx)),
      y: Math.max(0, Math.round(t.positionY + d.dy)),
    })
  }
  return moved
}
