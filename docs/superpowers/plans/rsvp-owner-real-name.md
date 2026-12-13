# Real name for an RSVP's first guest — display & search

**Goal:** When an admin sets a real name (`Guest.Label`) on the RSVP's own guest
(`SortOrder == 1`), every admin view still makes it obvious which RSVP that person is.
Rule: the RSVP name (what the guest typed) remains the stable key for the party; the
real name is extra info shown alongside it.

No migration — `Guest.Label` already exists.

---

## 1. `/admin/seating` — one-line name on a table

`web/app/admin/seating/lib/guest-name.ts` → `guestTableName()`

| Guest | Today | New |
|---|---|---|
| Owner, labelled `จอยลดา ใจดี`, RSVP `จอย` | `จอยลดา ใจดี` | `จอยลดา ใจดี (จอย)` |
| Owner, label already contains RSVP name (`จอย สมใจ`) | `จอย สมใจ` | `จอย สมใจ` (no redundant parens) |
| Owner, no label | `จอย` | `จอย` |
| Companion, labelled | `test123 (ผู้ติดตามของ จอย)` | unchanged |

Companions keep referring to the RSVP name, which now always appears on the owner's line.
Sidebar (`DraggableGuest`: label + generated name as subtitle) already reads fine — no change.

- [x] Update `guestTableName()` for `sortOrder === 1` (case-insensitive "contains" check)
- [x] Vitest cases for the table above

## 2. `/admin/rsvps` — show & search the real name

### API
- [x] `RsvpDto` gets `string? RealName` = trimmed `Label` of the guest with `SortOrder == 1`
      (null if none / no guests). Fill it in `ListPagedAsync` and `GetAsync`
      (one extra query or a projection — not N+1).
- [x] `ListPagedAsync` search also matches the owner guest's `Label`, ignoring case.
- [x] Unit tests in `RsvpServiceTests`: RealName populated; search by real name finds the RSVP.

### Web (`web/app/admin/rsvps/rsvps-table.tsx`)
- [x] Name cell: RSVP name stays primary; real name in muted parens after it, e.g. `จอย (จอยลดา ใจดี)`, when set
      and different from the RSVP name.
- [x] Detail dialog: add a `Real name` row (`—` when empty).
- [x] Search placeholder mentions real name.
- [x] Add `realName` to the web-side RSVP type.

## 3. `/table` (public seat search) — search by real name

Already matches `Name` **or** `Label` and shows the real name (`SeatingService.SearchGuestsAsync`).
Gap: the match is case-sensitive (`Contains` → `LIKE`), so English real names typed in a
different case are missed; the admin guest search already ignores case.

- [x] Make the match case-insensitive (`ToLower()` on both sides, like `ListGuestsPagedAsync`).
- [x] Unit test: search `"aOM"` finds a guest labelled `Aom`.

## Verification
- [x] `api/`: `dotnet build && dotnet test` (integration needs Docker; else `--filter "Category!=Integration"`)
- [x] `web/`: `npm run lint && npm test && npm run build`
- [ ] Manual check locally on `/admin/rsvps`, `/admin/seating`, `/table` (local DB only — no prod data changes)

## Notes
- "Label already contains the RSVP name" is a whole-word match (space separated, case-insensitive):
  a substring check would hide `(จอย)` behind `จอยลดา`, since Thai names have no spaces.
  So `พี่จอย` → `พี่จอย (จอย)`, `จอย สมใจ` → `จอย สมใจ`.
