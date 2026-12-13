# Admin: add gifts by hand + cash / transfer type on `/admin/gifts`

## Goal

- Admins can add a gift themselves (e.g. cash in an envelope, or a transfer the guest never
  sent a notice for).
- Every gift has a **type**: `transfer` (เงินโอน) or `cash` (เงินสด).
- Existing rows and the guest form keep working unchanged: the column defaults to `transfer`.

## Database (migration `AddGiftNoticeType`)

- `gift_notices.type` — `varchar(16) NOT NULL DEFAULT 'transfer'`.
  - Postgres fills every existing row with `transfer`; nothing to back-fill.
  - Safe to apply to Supabase **before** the deploy: the old API never names the column, and
    its inserts get the default.
- Entity: `GiftType` enum (`Transfer`, `Cash`) stored as lowercase string (`HasConversion`),
  `HasDefaultValue(GiftType.Transfer)`.

## API

- `POST /api/gift-notices/manual` — admin only (no guest rate limit), body
  `{ giver, amount, type, transferredAt, verified }`:
  - `giver` required (same rules as the guest form), `amount` required here (> 0, 2 dp),
    `type` required (`transfer` | `cash`), `transferredAt` optional → now, not in the future,
    `verified` optional → **true** (the admin entered it, so it is already checked).
  - No slip.
- Guest `POST /api/gift-notices` unchanged — always `transfer`.
- `PATCH /api/gift-notices/{id}` takes an optional `type`; omitted = keep the current one
  (so an old web build keeps working).
- DTO + list gain `type`. CSV export gains a `Type` column.
- Summary cards: keep current figures; add verified total split by type
  (`verifiedTransferTotal`, `verifiedCashTotal`).

## Web (`app/admin/gifts`, shadcn only)

- Header button **Add gift** → Dialog: Giver, Type (Select: เงินโอน default / เงินสด),
  Amount, Date & time (defaults to now, Bangkok), Verified checkbox (on).
  Saves via server action → toast → `router.refresh()`.
- Table: new **Type** column with a small Select per row to switch transfer ↔ cash
  (saves immediately, like Verified).
- Stat card "Verified total" shows the cash / transfer split underneath.
- Empty-state text mentions the Add gift button.

## Tests

- Unit (`GiftNoticeServiceTests`): manual create — validation, defaults (verified, now),
  type stored; guest create is always transfer; PATCH type changes / omitted keeps it;
  CSV has the Type column; summary split.
- Integration (`GiftNoticesApiTests`): `/manual` needs auth; round trip; old rows read as transfer.
- Web: lint, vitest, build.

## Rollout

1. Apply migration locally (Docker 5433) and test in the browser.
2. **Prod:** apply the migration to Supabase *before* tagging (you run it or approve it).
3. Commit → tag → deploy (web + API from the same tag).

## Checklist

- [x] Migration + entity + DbContext
- [x] Prod SQL: `docs/migrations/2026-12-13_AddGiftNoticeType.sql` (idempotent)
- [x] Service / controller / DTOs (+ PATCH type, CSV, summary)
- [x] API unit + integration tests (122 + 68 pass)
- [x] Web actions + Add gift dialog + Type column + stats
- [x] Local migration applied
- [ ] Browser test (user)
- [x] Pre-commit checklists (web: lint/test/build, api: build/test)
- [ ] Prod: run SQL on Supabase, then tag
