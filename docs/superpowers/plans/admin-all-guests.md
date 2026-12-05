# Admin: All Guests page (`/admin/guests`)

## Goal

A menu item to see every guest (one row per person, not per RSVP) and manage them in one place,
without dragging on the seating chart.

## What exists today

- Guests are rows in `guests`, generated from an RSVP's `GuestCount`
  (owner + "ผู้ติดตามคนที่ N").
- API: `PATCH /api/seating/guests/{id}` (rename / set table), `PATCH .../unassign`,
  regenerate per RSVP. No flat list, no add/delete of a single guest, no bulk move.
- `RsvpService.UpdateGuestCountAsync` adds/removes companions but does not re-sync the RSVP's
  `confirmed`/`pending` status (pre-existing gap; fixed here as part of the shared sync).

## Guest label (ชื่อจริงของผู้ติดตาม)

The generated name ("xxx (ผู้ติดตามคนที่ 1)") stays as is, so it is still clear whose companion
the guest is. Admin can set a separate **label** with the person's real name instead of renaming.

- New nullable column `guests."Label"` (max 100) + EF migration.
- `GuestDto` gains `label`. Shown as `label` with the generated name underneath, on the
  All Guests page and the seating chart / tables pages.
- `PATCH /api/seating/guests/{id}` accepts `label` (empty string clears it).
- Public table search (`/api/table-search`) also matches the label and lists table-mates by
  label when set (decided with the user).
- Regenerating guests for an RSVP drops labels (the rows are recreated); the UI warns about it.

## API (`SeatingController`, all `[Authorize]`)

| Endpoint | Does |
|----------|------|
| `GET /api/seating/guests` | Flat list of guests with a live RSVP: id, name, label, sortOrder, rsvpId, rsvpName, rsvpStatus, dietary, tableId, tableName |
| `POST /api/seating/guests` `{rsvpId, name}` | Add a person to an RSVP: `GuestCount + 1` (max 10), new guest unassigned, status re-synced |
| `DELETE /api/seating/guests/{id}` | Remove a person: `GuestCount - 1`, status re-synced. Refuses the last guest of an RSVP (delete the RSVP instead) |
| `POST /api/seating/guests/bulk-assign` `{guestIds, tableId?}` | Move many guests to one table (capacity checked for the whole batch, all-or-nothing) or unassign them (`tableId` null) |
| `GET /api/seating/guests/export` | CSV (UTF-8 BOM so Excel shows Thai): name, party, table, status, dietary |

## Web

- Nav: "All Guests" in the Guests group → `/admin/guests`.
- Stats cards: total guests · seated · unassigned.
- Toolbar: search (guest name or party name), table filter (All / Unassigned / each table),
  "Add guest", "Export CSV".
- Table (shadcn): checkbox · name (label + generated name) · party (RSVP owner) · table · dietary · row menu.
- Row menu: Set label (ชื่อจริง) / clear label, Move to table (select shows `n/capacity`, full tables disabled), Unassign,
  Remove (confirm dialog).
- Bulk bar when rows are selected: Move to table…, Unassign.
- Add guest dialog: pick party (searchable RSVP list), name.
- All actions return `{ ok, error }` like `updateGuest`, errors shown in a toast.

## Not in scope (ask if wanted)

- Wedding-day check-in (needs a new column + migration).
- Per-guest dietary (dietary stays on the RSVP).
- Bulk delete.

## Deploy order (important)

The API does **not** run migrations on startup. Once the new API is live, every guest query
selects `guests."Label"`, so the seating chart, the All Guests page and the public table search
all fail until the column exists. Apply `AddGuestLabel` to Supabase **before** tagging:

```bash
cd api/WeddingApi
export DESIGN_TIME_DB="<supabase connection string>"
dotnet ef database update   # adds a nullable column only; no existing data changes
```

Then tag. The old API ignores the extra column, so applying it early is safe.

## Done notes

- Writes on the page (label, move, add, remove) are super_admin only, like the other seating
  pages; every admin can view and export.
- Seating chart: click a guest's name inside a table to set the real name (shared
  `GuestLabelDialog`). Inside tables a labelled companion shows as
  "<real name> (ผู้ติดตามของ <RSVP name>)" (`guestTableName`).
- Remove is disabled for a party's only guest (the API refuses it too).
- The bulk bar is always rendered so ticking the first row does not shift the table.
- RSVP menu "Regenerate guests" now says it resets tables and names.

## Checklist

- [x] Migration `AddGuestLabel`; label in DTOs + PATCH
- [x] Unit tests (red) for label, list / add / delete / bulk-assign in `SeatingServiceTests`
- [x] Service + controller + DTOs; shared status sync also used by `UpdateGuestCountAsync`
- [x] Integration tests for the new endpoints (auth required)
- [x] Web: actions, page, client, nav; vitest for any pure helpers (filter/sort)
- [x] `dotnet build && dotnet test`; `npm run lint && npm test && npm run typecheck && npm run build`
- [x] Test locally (localhost:3000), no prod data touched
