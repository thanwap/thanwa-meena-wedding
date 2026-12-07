# Admin: cancel / restore an RSVP from `/admin/rsvps`

## Goal

Admins can mark an existing RSVP as **Cancelled** (and undo it) from the RSVP list. Today
Cancelled can only be picked when creating an RSVP in "Add Guest"; the manual status buttons
were removed in `4159d66` when confirmed/pending became automatic.

## What exists (no new endpoint needed)

- `PATCH /api/rsvps/{id}` `{status}` and `POST /api/rsvps/batch-status` `{ids, status}`.
- `RsvpService.UpdateStatusAsync` / `BatchUpdateStatusAsync`:
  - → `cancelled`: deletes the party's guests (frees their seats, drops labels).
  - `cancelled` → other, attending RSVP: regenerates guests, all unassigned.
- `SyncRsvpStatusAsync` never touches a cancelled RSVP.
- Web actions `updateRsvpStatus()` / `batchUpdateStatus()` exist but nothing calls them.

## Changes

### API (small hardening)

- `PATCH /api/rsvps/{id}` validates the status like `batch-status` does (400 on anything but
  pending / confirmed / cancelled). Today it stores any string.
- Restore always goes to `pending` (new guests are unassigned, so that is the correct
  derived status). The UI only sends `cancelled` or `pending`.
- Unit + integration tests for the validation and the cancel/restore round trip.

### Web (`app/admin/rsvps/rsvps-table.tsx`, super_admin only like the other writes)

- Row menu:
  - **Cancel RSVP**, shown when the status is not cancelled. Opens a confirm dialog:
    "Guests of this party are removed from the seating chart (tables and real names are lost)."
    Shows how many guests that is.
  - **Restore RSVP**, shown when cancelled. Confirm dialog: "Guests are recreated as unassigned
    (status Pending)." Declined RSVPs (attending = false) restore with no guests.
  - "Edit guest count" and "Regenerate guests" are disabled while cancelled (the API would
    recreate guests for a cancelled party otherwise).
- Bulk bar: **Cancel** and **Restore** next to Delete, same confirm dialogs with the count.
- After a change: update the rows and status counts in place (status chips/stats), toast,
  `router.refresh()` so a filtered view (e.g. "Pending") drops rows that no longer match.

## Check before building: Regenerate / guest count on a cancelled RSVP

`regenerate` and `guest-count` do not check for cancelled today, so they could create guests
for a cancelled party. Disable them in the UI; also refuse in the API (400) so it holds
everywhere.

## Done notes

- "Edit guest count" stays enabled on a cancelled RSVP but only changes the number; guests are
  generated from it on restore. "Regenerate guests" is disabled and the API refuses it (400).
- Total Guests (RSVP stats) now leaves out cancelled parties.
- Bulk Cancel / Restore act only on the selected rows they apply to (cancel skips cancelled ones).
- Tested on localhost with seeded PagingTest data: single and bulk cancel/restore, guests removed
  and recreated unassigned, stats and status chips update.

## Checklist

- [x] API: validate status on PATCH; refuse regenerate / guest-count for cancelled RSVPs (tests red first)
- [x] Integration tests: cancel removes guests, restore recreates them as pending
- [x] Web: row menu items + confirm dialog; bulk Cancel / Restore; disable guest-count/regenerate when cancelled
- [x] `dotnet build && dotnet test`; `npm run lint && npm test && npm run typecheck && npm run build`
- [x] Test locally (localhost), no prod data touched
