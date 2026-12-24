# Souvenir address on the transfer notice (ที่อยู่รับของชำร่วย)

Status: built and tested locally 2026-12-24; not committed or released

Guests who send a gift through แจ้งการโอน can, if they like, leave an address
so the couple can post them a souvenir (ของชำร่วย).

## Design

- **One optional multi-line field** for recipient name, address and phone, so a
  guest can paste the address block they already keep in LINE. Max 500 characters.
- It sits last in the form, after the slip. Blank never blocks sending.
- Only super admins see it: `/admin/gifts` and its CSV. Guests get no read-back,
  as with the rest of the notice.
- Deleting a notice deletes its address with it.

## Approaches considered

- **One field (proposed):** quickest to fill in and paste into; the couple reads
  it as is onto the parcel. A missing phone or postcode isn't caught.
- **Separate name / phone / address / postcode fields:** cleaner data for bulk
  courier import, but makes a short form long.
- **Separate souvenir form:** reaches guests who sent no transfer, but
  the couple must match addresses to gifts by hand.

## Out of scope

Tracking what has been posted, address autocomplete, editing an address in
admin, an address on hand-entered gifts.

## Checklist

### API
- [x] `GiftNotice.SouvenirAddress` (nullable, max 500) + EF migration `souvenir_address`
- [x] Create request accepts it: cleaned, line breaks kept, blank → null, over 500 → 400
- [x] Admin list DTO and CSV column (formula-escaped, quoted)
- [x] Unit + integration tests, including that the public response doesn't return it

### Web
- [x] Guest form textarea + validation + tests
- [x] `/admin/gifts`: address column → dialog with the full address and a copy button

### Release (only when asked)
- [ ] Back up, then apply the migration to Supabase **before** pushing to `main`
  (a push deploys, and the API doesn't auto-migrate)
- [ ] API live before the web form, so no address is silently dropped
