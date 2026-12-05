# Seating — move several tables at once

Page: `/admin/seating` (super admin only — table moving is already super-admin-only).
Scope: **web only**. No API / DB change — positions are still saved with the
existing `PATCH /api/seating/tables/{id}/position`, one call per moved table,
through the existing 400 ms debounced flush in `seating-client.tsx`.

## Interaction (agreed)

| Action | Result |
|---|---|
| Shift/⌘ + click a table | add / remove it from the selection |
| Shift + drag on empty canvas | draw a box; tables touching the box are added to the selection |
| Drag a **selected** table | every selected table moves by the same amount |
| Drag an **unselected** table | only that table moves (as today); selection is cleared |
| Click empty canvas (no drag) / Esc | clear selection |
| Plain drag on empty canvas | pan (unchanged) |

Selected tables get a blue ring. While dragging, the other selected tables
follow live (translate by the current drag delta), so the group shape is visible
before drop. On drop the group keeps its shape: the delta is clamped so the
left-/top-most table stops at 0 instead of each table clamping separately.

## Design

- `selectedTableIds: Set<number>` state in `seating-client.tsx`.
- New pure helpers in `web/app/admin/seating/lib/table-geometry.ts`:
  - `tableSize(shape)` — circle 256×256, rectangle 320×160 (matches the
    `h-64 w-64` / `h-40 w-80` classes in `droppable-table.tsx`).
  - `tablesInRect(tables, rect)` — ids of tables intersecting a canvas-space rect.
  - `moveTables(tables, ids, dx, dy)` — new positions with the group clamp at 0.
- `DragDropProvider onDragMove` → store the live delta (canvas units) in state;
  `DraggableTable` gets `selected` + `followOffset` props for the ring and the
  live translate. Cleared on drag end / cancel.
- `seating-canvas.tsx`: in the existing pointer handlers, Shift + pointerdown on
  empty space starts a marquee instead of a pan; render the box in canvas
  coordinates; on pointerup call `onSelectTables(ids)`. A pointerdown/up on empty
  space with no movement calls `onClearSelection`.
- `DragOverlay` for a group drag shows the grabbed table plus a "+N tables" badge.
- Esc listener on window clears the selection.

## Checklist

- [x] `table-geometry.ts` helpers + Vitest tests (`__tests__/seating-table-geometry.test.ts`)
- [x] Selection state, Shift/⌘+click toggle, blue ring
- [x] Shift + drag box-select on canvas (zoom-aware)
- [x] Group drag: live follow + group-clamped drop + debounced save
- [x] Clear selection on empty click / Esc / single-table drag
- [x] `npm run lint && npm test && npm run build`
- [x] Manual check on local (`localhost:3000/admin/seating`, local DB)
