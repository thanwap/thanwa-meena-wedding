# RSVP side (groom / bride) → seating table colours

**Goal:** An admin marks each RSVP as the groom's side (เจ้าบ่าว) or the bride's side (เจ้าสาว).
On the seating chart a table is tinted with that side's colour; a table holding guests from
both sides shows both colours. The two colours are set on a master settings page and are
always rendered light enough that the guest names stay readable.

Guests never see or choose this — the public RSVP form is unchanged.

---

## Decisions (defaults — say if you want otherwise)

| Question | Default |
|---|---|
| Where is the side stored? | On the RSVP (`rsvps.side`): every guest of the party inherits it. |
| Values | `groom`, `bride`, or empty (not set yet). |
| Who can change it? | Super admin (same as status / delete in the UI today). Viewers see it. |
| Table with no side-tagged guests | Stays white, as today. |
| Table with one side (+ untagged guests) | That side's colour. |
| Table with both sides | Split in half: groom colour on the left, bride on the right (hard edge, not a blend). |
| Default colours | Groom `#DBEAFE` (soft blue), bride `#FCE7F3` (soft pink). |
| "Light enough" | Any colour picked is lifted to HSL lightness ≥ 90 % when rendered, so a dark pick still becomes a pastel. Picker offers ~10 pastel swatches + a custom colour. |
| Where the colours live | New `app_settings` key/value table (the old `configs` table was dropped). |

---

## 1. API (`api/WeddingApi`)

### Data
- [x] `Rsvp.Side` (`string?`, max 10). EF config + migration `AddRsvpSide`.
- [x] `AppSetting` entity → `app_settings` (`key` PK varchar(100), `value` text, `updated_at`). Migration `AddAppSettings`
      (one migration for both is fine: `AddRsvpSideAndAppSettings`).

### RSVP
- [x] `RsvpDto.Side`; filled in list / get / create.
- [x] `PATCH /api/rsvps/{id}/side` `{ side: "groom" | "bride" | null }` → 400 on any other value.
- [x] `POST /api/rsvps/batch-side` `{ ids, side }` → `{ updated }`.
- [x] `AdminRsvpCreateRequest.Side` (optional).
- [x] `GET /api/rsvps?side=groom|bride|none` filter.
- [x] CSV export gets a `Side` column.

### Seating
- [x] `GuestDto.RsvpSide` (from `g.Rsvp.Side`) — overview, guest list, everywhere `ToGuestDto` is used.

### Side colours
- [x] `GET /api/settings/side-colors` (any admin) → `{ groom: "#rrggbb", bride: "#rrggbb" }`, defaults when unset.
- [x] `PUT /api/settings/side-colors` `[Authorize(Roles = "super_admin")]`, validates `^#[0-9a-fA-F]{6}$`.

### Tests
- [x] Unit: set / clear / invalid side; batch side; side filter; RsvpDto & GuestDto carry side;
      side-colours get defaults, put validation.
- [x] Integration: side PATCH round-trip (+ RsvpSide on seating overview); settings PUT forbidden without super_admin.

## 2. Web (`web/`)

### Colour helper — `web/lib/side-colors.ts`
- [x] `tableTint(hex)` → hex with HSL lightness raised to ≥ 90 % (unchanged if already lighter).
- [x] `tableBackground(guests, colors)` → `undefined` | single colour | `linear-gradient(90deg, groom 50%, bride 50%)`.
- [x] Vitest for both.

### Master page — `/admin/settings` (nav: Admin → "Settings", super admin only)
- [x] Two cards: เจ้าบ่าว / เจ้าสาว — swatch row + custom colour input (shadcn `Input type="color"`).
- [x] Live preview: a mini table showing sample names on groom / bride / split backgrounds.
- [x] Save via server action → `PUT /api/settings/side-colors`; toast.

### `/admin/rsvps`
- [x] "Side" column: badge tinted with the side colour (`เจ้าบ่าว` / `เจ้าสาว` / `—`).
- [x] Detail dialog: side `Select` (super admin; read-only for viewers).
- [x] Batch toolbar: "Set side" dropdown (groom / bride / clear).
- [x] Filter select next to the status filter: all / เจ้าบ่าว / เจ้าสาว / not set.
- [x] Add Guest dialog: optional side.

### `/admin/seating`
- [x] `GuestDto.rsvpSide` in `types.ts`; page loads side colours alongside the overview
      (shared to tables/guests/legend via `SideColorsContext`, no prop drilling).
- [x] `DroppableTable` background from `tableBackground()`; drop-target / full / search-match
      highlights still override it while active.
- [x] Small legend in the toolbar (● เจ้าบ่าว ● เจ้าสาว).
- [x] Sidebar guest: small colour dot for the side.

## Verification
- [x] `api/`: `dotnet build && dotnet test` (no Docker → `--filter "Category!=Integration"`)
- [x] `web/`: `npm run lint && npm test && npm run build`
- [ ] Local manual check: tag RSVPs, see one-colour and split tables, change colours on Settings (local DB only).
      Migration already applied to the local DB (port 5433).

## Deploy notes
- Migration must be applied to Supabase **before** tagging the API (API does not auto-migrate).
- API first (new fields are additive, old web ignores them), then web.
