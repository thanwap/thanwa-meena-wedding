# Seating: floor elements (non-table shapes) on the chart

Page: `/admin/seating`, super admin edits; other admins see them read-only.
Scope: **API + DB + web**. Needs an EF migration (apply to Supabase before the API deploy).

## Goal

Let the admin place shapes on the seating chart that are **not tables**: a
**circle** or a **rectangle** with a free-text label saying what it is, e.g.
"เวทีนักร้อง", "ลำโพง", "บาร์น้ำ", "ทางเข้า". They are for orientation only:
no seats, no guests, no capacity.

## Interaction

- **Add**: toolbar button **"Add Element"** (centred on the visible part of the
  canvas — not (100, 100), where new tables land and would hide it) and canvas right-click
  **"Add element here"** (next to "Add table here"). Both open a dialog:
  | Field | Notes |
  |---|---|
  | Label | required, ≤ 100 chars, placeholder "เช่น เวทีนักร้อง, ลำโพง" |
  | Shape | Circle / Rectangle |
  | Width, Height | canvas units; defaults circle 120×120, rectangle 400×160; 40–2000 |
  From right-click, the element is centred on the clicked point.
- **Look**: distinct from tables so they are not confused — slate/grey fill,
  dashed border, label centred, no seat badge. Circle with width ≠ height is
  drawn as an ellipse. Rendered **below** tables (lower z-index).
- **Move**: drag (super admin), same debounced position save as tables.
- **Edit / Delete**: small edit and delete buttons on the element (super admin),
  edit reuses the dialog; delete asks for confirmation (shadcn dialog).
- Elements are **not** drop targets for guests, not counted in "tables",
  not in table/guest search, not on `/admin/seating/manage`, not on the public
  `/table` page, not in CSV export.

- **Rotate (rectangles only)**: round handle above the top edge (on hover) —
  drag it around the centre; clicks onto 0/90/180/270 within 4°, Shift snaps
  to 15°. Also a "Rotation (°)" field in the dialog. The outline turns, the
  label stays upright. Stored as whole degrees 0–359 (`Rotation` column,
  default 0); a circle always has 0. Position stays the top-left of the
  un-rotated box; rotation is around the centre.

### Out of scope (v1)

- Resize handles on the canvas (size is set in the dialog).
- Including elements in multi-select / Shift-box / Arrange (align, grid…).
- Colour picker per element.

## Design

### DB / API (`api/WeddingApi`)

- New entity `FloorElement` → table `floor_elements`:
  `Id`, `Label` (varchar 100, required), `Shape` (varchar 20, `circle|rectangle`),
  `PositionX`, `PositionY`, `Width`, `Height`, `Rotation` (double), `CreatedAt`, `UpdatedAt`.
  (Rotation was folded into the same `AddFloorElements` migration — it had not reached Supabase yet.)
  Separate table (not a "kind" column on `wedding_tables`) so every existing
  table/guest query stays untouched.
- `AppDbContext`: `DbSet<FloorElement> FloorElements` + config.
- Migration `AddFloorElements` + SQL script `docs/migrations/2026-12-19_AddFloorElements.sql`.
- DTOs: `FloorElementDto(Id, Label, Shape, PositionX, PositionY, Width, Height)`,
  `FloorElementCreateRequest(Label, Shape, Width, Height, PositionX?, PositionY?)`,
  `FloorElementUpdateRequest(Label?, Shape?, Width?, Height?)`.
- `SeatingOverviewDto` gets `List<FloorElementDto> Elements` (added last, so
  existing consumers keep working).
- `SeatingService` / `ISeatingService`: create, update, update position, delete.
- `SeatingController` (already `[Authorize]`), validation → 400:
  - `POST   /api/seating/elements`
  - `PATCH  /api/seating/elements/{id}`
  - `PATCH  /api/seating/elements/{id}/position` (reuses `WeddingTablePositionRequest`)
  - `DELETE /api/seating/elements/{id}`

### Web (`web/app/admin/seating`)

- `types.ts`: `FloorElementDto`; `SeatingOverviewDto.elements`.
- `actions.ts`: `createElement`, `updateElement`, `updateElementPosition`, `deleteElement`.
- `components/floor-element.tsx`: `useDraggable` with id `move-element-{id}`,
  data `{ type: "element-move", elementId }`, `data-seating-table` attr so
  canvas panning ignores it; edit/delete buttons for super admin.
- `components/element-dialog.tsx`: shared create/edit dialog (shadcn
  `dialog`, `input`, `label`, `select`).
- `seating-canvas.tsx`: render elements before tables; second context-menu item.
- `seating-client.tsx`: `elements` state, `handleDragEnd` branch for
  `element-move`, DragOverlay preview, create/update/delete handlers,
  debounced position save (separate pending map from tables).
- `seating-toolbar.tsx`: "Add Element" button (super admin).

## Checklist

- [x] API: entity, DbContext config, DTOs, service, controller
- [x] API: migration `AddFloorElements` + SQL script in `docs/migrations/`
- [x] API tests: unit (service create/update/position/delete, overview includes elements) + integration (endpoints, 400 on bad input)
- [x] Web: types + server actions
- [x] Web: element component, dialog, canvas + context menu, toolbar button
- [x] Web: drag-to-move + debounced save, edit, delete with confirm
- [x] Web tests (vitest) for the dialog / element rendering
- [x] `dotnet build && dotnet test` (api), `npm run lint && npm test && npm run build` (web)
- [x] Manual check on local dev (throwaway Postgres, Playwright): add from toolbar + right-click, drag, edit size, delete — all persist after reload
- [x] Rotation for rectangles (handle + dialog field), tests, manual check
- [ ] Before deploy: apply migration to Supabase, then deploy API, then web
