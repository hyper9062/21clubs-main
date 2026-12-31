# 21 Games

Static frontend of the lottery platform, served from Vercel (`21clubs.vercel.app`) with all
gameplay data coming from the Supabase edge function `g21games`.

- `index.html` – the whole SPA (inline icon sprite, `window.CONFIG` points at the edge function).
- `assets/` – JS/CSS/image chunks referenced by the bundles.
- `web/` – domain bootstrap file (`/web/config?_key=ar048`).
- `assets/js/auth21.js` – the only hand-written file: `/?code=…` forwarder, session handoff and
  the logged-out "Event Rewards" bottom sheet shown when a visitor taps a lottery tile.
- `vercel.json` – static deploy: SPA rewrite to `index.html`, immutable caching for `/assets`.

## Backend

Edge base: `https://mynujxhukzcfhsrreqiw.supabase.co/functions/v1/g21games`

It answers the platform API (`/api/webapi/*`, `/api/Lottery/*`) and the five lottery draws:
`/WinGo/*`, `/K3/*`, `/D5/*`, `/TrxWinGo/*`, `/MotoRace/*`.

Login is phone + password against Supabase auth; the web token is `g21.<phone>`, sent as
`Authorization: <token>` (`tokenHeader` must stay empty, the client concatenates the two).

## Test player

| phone | password | balance |
| --- | --- | --- |
| 9000000001 | Test@1234 | ₹100,000 |

Login still shows the slide captcha — drag it to the end of the bar.

## Deploy

Push to `main`; Vercel builds it as a static site (no build step, root directory `/`).
Nothing else to configure.

## New site on a new Supabase project

1. Create the project, then run `supabase/gift-codes.sql` once. It adds the
   multi-claim gift-code columns, the `g21_gift_code_claims` log and the
   `g21_redeem_gift_code` function (one claim per player, optional deposit
   requirement, optional user limit that closes the code by itself).
2. Deploy `supabase/functions/g21games/index.ts` as the `g21games` function
   with `verify_jwt` off.
3. Point the site at the new project: `window.CONFIG.VITE_API_URL` in
   `index.html` and `app.html`, and `API` at the top of
   `21clubsadmin/js/app.js`.
4. Sign in to the operator console and open **Gift Codes** to issue codes.
   VIP "level maintenance" needs no SQL: the edge derives it from the bet
   history and keeps `g21_users.vip_deducted` in step for the header badge.

