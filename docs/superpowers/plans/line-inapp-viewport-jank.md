# LINE in-app browser: scroll jank + RSVP bounce

## Problem

Opened from LINE on iPhone, the landing page stutters while scrolling and the
RSVP form jumps around when typing starts.

## Evidence

Measured on a real device with `/debug-viewport` (LINE 26.17.0, iOS 18.7):

- While scrolling, LINE collapses/expands its toolbar and resizes the web view
  **every frame**: `innerHeight` moves between 745 and 839 px (94 px) with a
  `resize` event per step.
- `svh`, `lvh` and `vh` all follow `innerHeight` exactly. In Safari `svh` is
  constant; in LINE it is not.
- On the debug page both an animated block (A) and a static block (B)
  stuttered, at the top and bottom of the page — where the toolbar moves.
  So the scroll-driven `.reveal` animation is **not** the cause.

Measured on production in WebKit (iPhone 14 emulation):

- Everything above the RSVP form that is sized in `svh` (hero `100svh`,
  invitation runway `120svh`, invitation card width from `100svh`) resizes
  with the viewport. An 80 px height change moves the form 238 px; 300 px
  moves it 892 px.
- Typing alone (no viewport change) moves nothing.

## Root cause

The landing layout is sized in `svh`, which LINE's web view changes on every
frame of its toolbar animation. Each frame re-lays-out the hero and the
invitation section and shifts everything below by ~3× the toolbar delta.

Not yet confirmed: that the keyboard also resizes the web view in LINE (the
pasted log was cut off before the input test). The fix below removes the
dependency either way; the RSVP bounce is re-tested on the device afterwards.

## Fix

Freeze the viewport height the landing page lays out against.

- [x] `app/globals.css`: add `--svh: 1svh` on `:root` (fallback, no JS needed).
- [x] `app/layout.tsx`: tiny inline script in `<head>` that sets
      `--svh` to `innerHeight / 100` px before first paint, and updates it
      only when the **width** changes (rotation), never on height-only resizes.
- [x] Replace every `svh` on the landing page with `calc(var(--svh) * N)`:
  - `app/page.tsx`: `lg:min-h-svh`, `h-svh`, `lg:h-[min(80svh,880px)]`,
    `bottom-[27svh]`, `top-[max(5svh,32px)]`, `-mt-[22svh]`
  - `app/globals.css`: `.inv-runway` (`120svh`), `.inv-stage --card-w`
    (two `100svh` uses)
- [x] Leave alone: `.reveal` animation, `app/table`, gallery/lightbox `vh`
      (overlays, not in the page flow), `InvitationCard.measure()` (moves only
      the sticky offset, shifts no content).

## Verification

- [x] WebKit probe: resize viewport height by −80 / −300 px at the RSVP form;
      form's document offset must not change (was 238 / 892 px).
- [x] Safari/desktop layout unchanged (hero, invitation scene at 390 px and
      1280 px wide).
- [x] `npm run lint && npm test && npm run build`.
- [x] After deploy: on the iPhone in LINE, scroll the landing page and type in
      the RSVP name field. If typing still bounces, capture the
      `/debug-viewport` log for the input-focus step.
- [x] Once confirmed fixed: delete `app/debug-viewport/`.
