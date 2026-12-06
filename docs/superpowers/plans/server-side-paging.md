# Server-side paging for admin lists

RSVPs and Guestbook already page in the API. All Guests and Gifts loaded every row and
filtered in the browser. Move filtering, counting and paging into SQL.

## All Guests (`GET /api/seating/guests`)

- Query: `page` (1), `pageSize` (20, max 100), `search` (guest name, real name or party,
  case-insensitive), `table` (`all` | `unassigned` | table id).
- Response `GuestPageDto`: `items` (one page, each with `partySize`), `totalCount`, `page`,
  `pageSize`, `totalPages`, `stats` {total, seated, unassigned} (whole list, not the filter),
  `tables` [{id, name, capacity, seated}] for the filter and the move dialog.
- One projection query (no Include), one count, one grouped count by table.
- `GET /api/seating/guests/parties`: attending, not cancelled RSVPs with their size, for the
  Add guest dialog (loaded when the dialog opens).
- Web: page/search/table in the URL (shared `Pagination`), the page no longer loads the whole
  seating overview. Selection keeps each guest's table so seats left still work across pages.

## Gifts (`GET /api/gift-notices`)

- Same pattern: `page`, `pageSize`; response with `items`, totals and summary
  (verified count, verified total, slips).

## Deploy note

Web and API deploy together on the tag; the old web reads the new response shape wrongly
for the minute or two between them (admin pages only).

## Checklist

- [x] Unit tests (red) for paged guests, parties, paged gifts
- [x] Service + controller
- [x] Integration tests
- [x] Web: guests + gifts use the API paging
- [x] Checks; browser test locally with seeded local data (removed after):
      guests paging, search (back to page 1), table filter, selection across pages + bulk move
      (seats left correct), Add guest (parties loaded on open); gifts paging, summary covers all
      rows and updates after Verified.
- Fixed on the way: table filter listed "All tables" / "Unassigned" after the tables (object
  key order puts integer keys first).
- Known, not from this change: hydration warning on sidebar button ids (admin shell), shows on
  untouched pages like /admin/rsvps too.

Gifts also signs slip URLs only for the page shown (before: every slip on each load).
