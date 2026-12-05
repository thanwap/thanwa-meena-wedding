# Fix: ghost guests block seating after an RSVP is deleted

## Bug

On prod, dragging guests onto "4. ER KCMH จส." (shown 5/8) failed with a 500.
Vercel logs: `Failed to update guest: 400 {"error":"Table is at full capacity."}`.

## Root cause

- `RsvpService.DeleteAsync` / `BatchDeleteAsync` only set `rsvps.DeletedAt`. The
  RSVP's rows in `guests` stay, with `TableId` still set.
- `SeatingService.GetOverviewAsync` loads `Guests.ThenInclude(Rsvp)`. Rsvp has a soft-delete
  query filter and is a required navigation, so EF drops those guests and the UI shows 5.
- `SeatingService.UpdateGuestAsync` loads `Include(t => t.Guests)` with no Rsvp join, so it
  counts the ghosts: 8 >= 8, so it reports "full capacity".

Prod data (2026-12-05), confirmed with a read-only query:

| Table | Visible | Ghosts | Ghost rows |
|-------|---------|--------|-----------|
| 11 — 4. ER KCMH จส. | 5 | 3 | guests 48, 49, 50 (RSVP 39 จอย, deleted 2026-10-27) |
| 29 — 18. บ้านยายเจ้าบ่าว 2 | 7 | 1 | guest 183 (RSVP 106 ป้าติ๋ว, deleted 2026-11-30) |

There are also unseated ghost rows (`TableId` NULL, e.g. RSVP 1). They do no harm, but they are clutter.
There is no RSVP restore feature, so deleting these rows loses nothing.

## Plan

- [x] Unit test (red): deleting an RSVP removes its guests (`DeleteAsync` and `BatchDeleteAsync`)
- [x] Unit test (red): the capacity check ignores guests whose RSVP is soft-deleted
- [x] `RsvpService.DeleteAsync` / `BatchDeleteAsync`: call `_seating.DeleteGuestsByRsvpAsync`
      (same as the cancel path in `BatchUpdateStatusAsync`)
- [x] `SeatingService.UpdateGuestAsync`: count only guests with a live RSVP
      (`table.Guests.Count(g => g.Id != guest.Id && g.Rsvp.DeletedAt == null)`), which also stops
      a guest already at the table from counting against itself
- [x] Web: show the API error text in the toast instead of a generic "Failed to save"
      (the server action should return `{ error }` rather than throw, so prod does not hide it behind a digest)
- [x] `dotnet build && dotnet test` (unit + integration), and the web checklist if web is touched
- [ ] (Optional, not needed once the capacity fix ships) Prod data cleanup. Leftover ghost rows are harmless:
      `DELETE FROM guests g USING rsvps r WHERE r."Id" = g."RsvpId" AND r."DeletedAt" IS NOT NULL;`

The web toast also rolls a guest back to Unassigned when the API refuses the seat.
