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

type Pos = Map<number, { x: number; y: number }>

function withBox(tables: Positioned[], ids: ReadonlySet<number>) {
  return tables
    .filter((t) => ids.has(t.id))
    .map((t) => ({ t, ...tableSize(t.shape) }))
}

function toPositions(entries: { id: number; x: number; y: number }[]): Pos {
  const out: Pos = new Map()
  for (const e of entries) {
    out.set(e.id, { x: Math.max(0, Math.round(e.x)), y: Math.max(0, Math.round(e.y)) })
  }
  return out
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom"

/** Line the tables up by edge or centre on one axis; the other axis is untouched. */
export function alignTables(
  tables: Positioned[],
  ids: ReadonlySet<number>,
  mode: AlignMode,
): Pos {
  const group = withBox(tables, ids)
  if (group.length < 2) return new Map()
  const horizontal = mode === "left" || mode === "center" || mode === "right"
  const start = (g: (typeof group)[number]) => (horizontal ? g.t.positionX : g.t.positionY)
  const size = (g: (typeof group)[number]) => (horizontal ? g.width : g.height)
  const min = Math.min(...group.map(start))
  const max = Math.max(...group.map((g) => start(g) + size(g)))

  return toPositions(
    group.map((g) => {
      const s = size(g)
      const v =
        mode === "left" || mode === "top"
          ? min
          : mode === "right" || mode === "bottom"
            ? max - s
            : (min + max) / 2 - s / 2
      return horizontal
        ? { id: g.t.id, x: v, y: g.t.positionY }
        : { id: g.t.id, x: g.t.positionX, y: v }
    }),
  )
}

/** Keep the two outer tables in place and give the ones between equal gaps. */
export function distributeTables(
  tables: Positioned[],
  ids: ReadonlySet<number>,
  axis: "x" | "y",
): Pos {
  const group = withBox(tables, ids)
  if (group.length < 3) return new Map()
  const start = (g: (typeof group)[number]) => (axis === "x" ? g.t.positionX : g.t.positionY)
  const size = (g: (typeof group)[number]) => (axis === "x" ? g.width : g.height)
  group.sort((a, b) => start(a) + size(a) / 2 - (start(b) + size(b) / 2))

  const first = start(group[0])
  const last = group[group.length - 1]
  const span = start(last) + size(last) - first
  const gap = (span - group.reduce((s, g) => s + size(g), 0)) / (group.length - 1)

  let cursor = first
  return toPositions(
    group.map((g) => {
      const v = cursor
      cursor += size(g) + gap
      return axis === "x"
        ? { id: g.t.id, x: v, y: g.t.positionY }
        : { id: g.t.id, x: g.t.positionX, y: v }
    }),
  )
}

/**
 * Lay the tables out in ceil(sqrt(n)) columns from the selection's top-left
 * corner. Cells are sized to the largest table; each table is centred in its
 * cell. Order follows the current layout: rows by Y, then each row by X.
 */
export function gridTables(
  tables: Positioned[],
  ids: ReadonlySet<number>,
  gap = 64,
): Pos {
  const group = withBox(tables, ids)
  if (group.length < 2) return new Map()
  const cols = Math.ceil(Math.sqrt(group.length))
  const cellW = Math.max(...group.map((g) => g.width))
  const cellH = Math.max(...group.map((g) => g.height))
  const originX = Math.min(...group.map((g) => g.t.positionX))
  const originY = Math.min(...group.map((g) => g.t.positionY))

  const byY = [...group].sort((a, b) => a.t.positionY - b.t.positionY)
  const entries: { id: number; x: number; y: number }[] = []
  for (let row = 0; row * cols < byY.length; row++) {
    const cells = byY
      .slice(row * cols, row * cols + cols)
      .sort((a, b) => a.t.positionX - b.t.positionX)
    cells.forEach((g, col) => {
      entries.push({
        id: g.t.id,
        x: originX + col * (cellW + gap) + (cellW - g.width) / 2,
        y: originY + row * (cellH + gap) + (cellH - g.height) / 2,
      })
    })
  }
  return toPositions(entries)
}
