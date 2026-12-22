# Table zones — help bridesmaids send guests to their table

**Goal:** a bridesmaid who knows nobody asks a guest's name, searches it on `/table`, and can say
"โต๊ะ 12 · โซน A, ซ้ายมือของเวที". Terms: see `CONTEXT.md` (Zone, Table coordinator).

## Decisions (agreed with the user, 2026-12-22)

- Bridesmaids ask the **name first** and use the public **`/table`** page. No login, no new role.
- A Zone is a **place in the venue**, not a guest group: name + optional directions.
- `/table` never shows a guest's side, dietary notes or anything else not already public.
- Guest not found / no table yet: the page says what to do next and points to the ผู้ดูแลโต๊ะ, who
  seats them from `/admin/guests` (super_admin account).
- Tables get a zone by selecting them on the Seating Chart (many at once) or in Edit Table (one).
- One table has at most one zone; none is allowed. Zone names are unique (ignoring case).
- Deleting a zone keeps its tables and their guests; the tables just have no zone. Confirm first,
  with the number of tables.
- Zone is shown as text on the chart, not a colour: the table fill already means groom / bride side.
- super_admin edits; viewer reads.

Not in scope: check-in, bridesmaids seating guests themselves, drawing zone areas on the chart.

## API

- [x] `zones` table (`Name` ≤ 50 unique, `Directions` ≤ 200 null); `wedding_tables.ZoneId` null, FK on delete set null
- [x] `GET/POST /api/zones`, `PUT/DELETE /api/zones/{id}`
- [x] `POST /api/seating/tables/bulk-zone` `{tableIds, zoneId?}` (null clears)
- [x] `PATCH /api/seating/tables/{id}` accepts `zoneId` (null = unchanged, 0 = clear)
- [x] Zone in: seating overview, guest list + CSV, public table search (name + directions)
- [x] Unit + integration tests; migration + SQL script

## Web

- [x] `/admin/zones` page + nav item
- [x] Seating Chart: Zone menu for the selected tables, zone under the table name, Edit Table field
- [x] Zone on Seating Tables and All Guests (row, table filter, move dialog)
- [x] `/table`: zone + directions, next-step messages, wording that suits guest and bridesmaid
- [x] Vitest; lint, typecheck, build; browser check on local DB

## Deploy order (important)

The API does not migrate on startup, and a push to `main` deploys. Without the new column every
seating query and `/table` fail, so:

1. Back up production (`docs/database-backup.md`).
2. Run `docs/migrations/2026-12-22_AddZones.sql` on Supabase. It only adds a table and a nullable
   column, so the API that is live now keeps working.
3. Push to `main`.
4. Create the zones, assign tables, then search a few names on `/table` from a phone.
