# Seating — search tables by name

On `/admin/seating`, admins can type a table name and the matching tables turn a different colour on the canvas.

Web only. No API change and no migration.

## Behaviour

- A search box ("Search tables…") sits in the toolbar, next to the assigned badge.
- Matching ignores case and surrounding spaces, and finds the text anywhere in the name, so "5" finds "Table 5" and "Table 15".
- Matching tables get an amber border, an amber-50 background and an amber ring. Amber is used so they can't be mistaken for blue (selected / drop target) or red (full).
- Tables that don't match stay as they are (user decision: no fading).
- The badge next to the box shows how many tables match ("3 found", or "0 found" in red).
- Esc or the × button clears the search.
- With the box empty, the canvas looks exactly as it does now.
- Super admins and normal admins both get the search; it only reads data.

## Changes

- [x] `lib/table-search.ts`: `tableMatchesSearch(name, query)`, which normalises the text (trim, lower-case) and does a substring match. An empty query matches nothing.
- [x] `__tests__/table-search.test.ts`: unit tests for case, spaces, Thai text, the empty query and partial matches.
- [x] `seating-client.tsx`: `tableSearch` state, and a `matchedTableIds` set computed with `useMemo`; pass both down.
- [x] `seating-toolbar.tsx`: shadcn `Input` with a search icon, a clear button and the match-count badge.
- [x] `seating-canvas.tsx` → `draggable-table.tsx` → `droppable-table.tsx`: a `searchMatch: boolean` prop that applies the classes. Drop-target colours still win while dragging.
- [x] Check: `npm run lint && npm test && npm run build`
- [ ] Browser test on localhost (user)
