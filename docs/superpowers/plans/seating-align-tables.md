# Seating: align and arrange the selected tables

Page: `/admin/seating`, super admin only.
Scope: **web only**. No API or DB change. New positions are saved through the
existing `queuePositionSave(moves)` in `seating-client.tsx`, which sends one
`PATCH /api/seating/tables/{id}/position` per table.

## Interaction

When **2 or more tables are selected** (Shift/⌘+click or Shift+drag box), an
**Arrange** dropdown (shadcn `dropdown-menu`) appears in the toolbar next to
zoom, showing "Arrange (N)":

| Item | Result | Needs |
|---|---|---|
| Align left / center / right | Same left edge / same center / same right edge (X only) | ≥ 2 |
| Align top / middle / bottom | Same top edge / same center / same bottom edge (Y only) | ≥ 2 |
| Distribute horizontally | The leftmost and rightmost tables stay; the ones between get **equal gaps** | ≥ 3 |
| Distribute vertically | Same, top to bottom | ≥ 3 |
| Tidy into grid | Lays the tables out in neat rows and columns with an even gap | ≥ 2 |

Details:
- Align uses each table's own footprint (circle 256×256, rectangle 320×160), so
  mixed shapes still line up by edge or by center.
- Align left/top lines up to the left-most/top-most edge already there, so the
  selection does not move away from where it is.
- **Tidy into grid**: number of columns = `ceil(sqrt(N))`, gap of 64 between
  tables, cells sized to the largest table (each table is centered in its
  cell). It starts at the selection's top-left corner. Order is current
  position: row by row, by Y then X, so it stays close to the layout the user
  already had.
- Positions are rounded and clamped to ≥ 0. The selection stays after
  arranging, so the user can apply another command right away.

## Design

- Pure helpers in `web/app/admin/seating/lib/table-geometry.ts`:
  - `alignTables(tables, ids, mode)` where mode is `left|center|right|top|middle|bottom`
  - `distributeTables(tables, ids, axis)` where axis is `x|y`
  - `gridTables(tables, ids, gap = 64)`
  - All return `Map<id, {x, y}>`, the same shape as `moveTables`.
- `seating-client.tsx`: `handleArrange(map)` updates the table state
  optimistically and calls `queuePositionSave(map)`.
- `seating-toolbar.tsx`: new props `selectedCount` and `onArrange(command)`.
  The dropdown uses Remix icons (`RiAlignLeft`, `RiAlignCenter`, `RiAlignRight`,
  `RiAlignTop`, `RiAlignVertically`, `RiAlignBottom`, `RiLayoutGridLine`, and so on).

## Checklist

- [x] Geometry helpers + Vitest tests
- [x] Toolbar Arrange dropdown (shown when ≥ 2 selected; distribute disabled when < 3)
- [x] Wire into `seating-client.tsx` with optimistic update + debounced save
- [x] `npm run lint && npm test && npm run build`
- [x] Manual check on local (`localhost:3000/admin/seating`, local DB, restore positions afterward)
