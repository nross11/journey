# Journey (prototype)

A habit tracker first, with a small voxel RPG on the side. Real habits grow your hero's stats; short daily runs fight boar packs and then Gristle the Boar King.

- **Frontend:** plain HTML/CSS/ES modules in `public/` (no build step). three.js r128 is vendored in `public/vendor/`.
- **Backend:** one Cloudflare Worker (`src/worker.js`) with D1. Google sign-in is verified in the Worker (Compound pattern), then our own 180-day session cookie.
- **Data:** one D1 row per log `(user, day, habit, value)`; small `settings` and `game` documents; a localStorage copy for offline use.
- **Shared rules:** `public/js/rules.js` (XP, streaks, decay, rest) and `public/js/combat.js` run in the browser, and the Worker reuses `rules.js` for reminders.

## Run it locally

```sh
npm install
cp .dev.vars.example .dev.vars          # turns on the "Dev sign-in" button (localhost only)
npx wrangler d1 migrations apply journey --local
npx wrangler dev                        # http://localhost:8787
npm test                                # rules, combat and Worker tests
```

## Deploy (first time)

```sh
npx wrangler login
npx wrangler d1 create journey          # paste the id into wrangler.jsonc (database_id)
npx wrangler d1 migrations apply journey --remote
node scripts/vapid-keys.mjs             # put VAPID_PUBLIC_KEY in wrangler.jsonc vars
npx wrangler secret put VAPID_PRIVATE_JWK   # paste the private JWK it printed
npx wrangler deploy                     # https://journey.nross11.workers.dev
```

Then add `https://journey.nross11.workers.dev` to the Google OAuth client's **Authorized JavaScript origins**, and put the client ID in `GOOGLE_CLIENT_ID` in `wrangler.jsonc`. For the home-screen redirect sign-in flow, also add `https://journey.nross11.workers.dev/api/auth/google/redirect` as an **Authorized redirect URI** (unverified whether Google requires it for this flow; adding it is harmless).

## Things to test on an iPhone early

1. Add to Home Screen, open it from there, and sign in with Google. Inside the home-screen app the page uses Google's full-page redirect flow instead of a popup, because popups may bounce out to Safari (unverified either way until tested).
2. Turn on reminders from the home-screen app (Settings → Reminders → Set up this device), then "Send a test now". iOS only allows web push for home-screen apps.

## Numbers

Every XP, level, decay, combat and loot number is a first guess from the design doc. Tuning knobs live at the top of `rules.js` (`T`) and in `combat.js`.
