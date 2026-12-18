# Mini Tracker

A mobile-friendly miniatures collection tracker. It currently covers **D&D Icons of the Realms** and **Critical Role** minis.
It covers every Icons of the Realms category on
[MinisGallery](https://www.minisgallery.com/index.php?id=icons-of-the-realms): Core Sets,
Premium Sets, Special Release Sets (Warbands, Adult Dragons, Classic Monsters and more), Premium Figures and Promos,
plus [Critical Role](https://www.minisgallery.com/index.php?id=critical-role-miniatures). That's 303 sets and 3,384 minis.

## Features

- Browse by set, by sub-series (for example Warbands), by whole category, or everything at once,
  with **% complete** at every level.
- **Quick add/remove**: use the `−` / `+` buttons to track duplicates, or tap the number badge to toggle owned.
- Filters for **Owned / Missing / Duplicates / Wishlist**, plus rarity, size, search and sort.
- Mark a whole set owned or clear it, with undo.
- Tap a mini's picture to see it larger.
- **Accounts** (email and password): each user's collection is stored in Postgres and syncs across devices.
  Guests can use the tracker without an account, with their collection saved in the browser. When a guest signs up or
  logs in, their browser collection is merged into the account.
- **Export or import** a JSON backup from the menu. Users can delete their account, which also deletes their collection.

## How it works

- `server.js`: an Express app that serves `public/` and the JSON API under `/api`, and runs DB migrations on startup.
- `src/api.js`: routes for signup, login, logout, the current user, account deletion, and reading or updating the collection.
- `src/auth.js`: scrypt password hashing, and random session tokens stored hashed in Postgres and sent as an
  `HttpOnly; SameSite=Lax` cookie (with `Secure` over HTTPS). Sessions last 30 days and renew as they're used.
  Auth endpoints are rate-limited per IP.
- `src/db.js` and `migrations/*.sql`: the schema (`users`, `sessions`, `collection_items`), applied in order, each once.
- `public/auth.html` + `public/auth.js`: the log in, sign up and delete-account pages (`/login`, `/signup`,
  `/delete-account`). They return you to the set you came from, where any guest collection is merged into the account.
- `public/diag.js`: reports browser JS errors to the server log (`[client] …` lines in Railway); add `?debug` to the URL
  to also log screen/layout details and which element each tap hit.
- `public/app.js`: the front end. When logged in, it syncs changes in batches: it sends the minis that differ from
  what the server has, retries if offline, and makes a final save when the tab closes.

Mutating API calls must be `application/json`, so plain cross-site form posts are rejected. Mini keys are checked against
`public/data/minis.json`. Without `DATABASE_URL` the app still runs, but in guest-only mode.

## Run locally

```sh
npm install
DATABASE_URL=postgres://user:pass@localhost:5432/minis npm start   # http://localhost:3000
```

| Env var | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string. Optional; without it the app runs in guest-only mode. |
| `PORT` | Port to listen on (default 3000). Railway sets it. |
| `ADMIN_EMAILS` | Comma-separated account emails that get the **Backup** buttons in the menu: CSV downloads of all accounts (no passwords) and all collections. |

## Tests

Browser tests live in `tests/` (Playwright, not a dependency of the app; install it with `npm i -g playwright`).
`tests/run.js` starts two local servers, one with a database and one in guest-only mode, and runs every suite:

```sh
TEST_DATABASE_URL=postgres://postgres@localhost:5432/minis_test NODE_PATH=$(npm root -g) node tests/run.js
node tests/run.js --perf   # also prints load and tap timings with the CPU slowed to phone speed
```

Use a throwaway database: the tests create accounts.

## Deploy to Railway

This repo holds several projects, so each one is its own Railway service. There is no `railway.json`,
because Railway has deprecated config-as-code. These settings live on the service instead:

| Setting | Value |
| --- | --- |
| Source | this repo, branch `main` |
| Root Directory | `/mini-tracker` |
| Watch Paths | `/mini-tracker/**` (changes to other projects don't redeploy this one) |
| Healthcheck Path | `/health` |
| Restart Policy | On failure |
| Variable `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (Railway Postgres in the same project, over the private network) |

Railpack detects Node from `package.json` and runs `npm start`. The server listens on Railway's `PORT`.

## Refreshing the mini list

```sh
npm run scrape       # python3 scripts/scrape.py
```

This crawls every category listed in `CATEGORIES` in `scripts/scrape.py` on MinisGallery and rewrites `public/data/minis.json` and `public/data/minis.js`.
Saved collections are keyed by set and mini number and name, so they keep working after a refresh.

### Fixing MinisGallery mistakes

Add the fix to `data/corrections.json` under `overrides`, keyed by the mini's key (`<set id>/<mini id>`, as listed in
`data/published-keys.txt`), then apply it without re-scraping:

```json
"overrides": {
  "icons-of-the-realms-ghost-light/12-zombie": { "number": "14", "note": "Number printed on the base." }
}
```

```sh
python3 scripts/scrape.py --apply-corrections
```

Fixable fields are `number`, `name`, `rarity`, `size` and `image` (a full image URL). The key itself never changes, so saved collections are
unaffected, and the app shows the correction and what MinisGallery lists. Corrections are re-applied on every scrape.
If MinisGallery later fixes a mini itself, its key changes and the scraper stops. Add an `aliases` entry from the new key
to the old one, and the mini keeps its key.

### Upcoming sets

A set whose release date is still ahead (`May 2027` counts from the 1st) is kept in the data but hidden and not counted
until that date, or until its id is listed under `ready` in `data/organization.json`. Admins (`ADMIN_EMAILS`) get a
banner when sets have passed their release date, a week of grace later, without a catalog refresh since (or with no minis
listed yet), and an **Upcoming sets…** menu item that lists both groups.

### My minis (Add a mini)

Anyone can add a mini the catalog lacks (name, optional set, number, rarity, size, note and a photo taken or chosen on
the device; photos are shrunk to ~800px JPEG). They appear in a **My minis** set and are not counted in any progress.
Guests keep them in the browser (`mini-tracker:custom`); accounts keep them in the `custom_minis` table, and guest
minis move into the account on login. Ticking **Suggest this for the catalog** flags a mini for the admin: the admin
menu's **Backup: added minis (CSV)** lists every added mini, suggestions first, with a photo link for the suggested
ones. Add the good ones to `data/additions.json` so everyone gets them.

### Minis MinisGallery doesn't list

Add a set to `data/additions.json` (see its `_readme`) and run `python3 scripts/scrape.py --apply-corrections`. Its minis
get keys like any other and survive every scrape; once MinisGallery lists a set with the same id, the addition is skipped.
Never remove a set that has shipped: its keys are published.

### Releases, product sets and promos

The release layout (anyone can switch between it and MinisGallery's classic categories from the menu, which reloads
the page; classic is the default; `?layout=releases` / `?layout=classic` also switch) organizes
sets the way they are sold. Each release (a Core Set) shows its booster checklist, including chase and A/B variants,
plus its promos. Premium and boxed minis listed on a release page move to their own product set, listed under the
release in the sidebar. A listing that appears in several places (say Lord Soth on the Dragonlance page and in the
*Lord Soth on Greater Death Dragon* premium set) is one mini: it shows the highest count saved under any of its keys,
and changes are saved under all of them.

- Release rows count boosters only; product sets count their own minis.
- The top bar counts everything except promos; promos have their own counter.

The layout is built by `scripts/organize.py` from `data/organization.json` (collector's-box exclusives that are
promos, product sets MinisGallery has no page for, listings that are the same mini; its `_about` explains the rules)
and is written into `minis.json` as `org`. After editing it, run `python3 scripts/scrape.py --apply-corrections`. It
only changes what is displayed; keys and saved collections stay as they are, and the scraper refuses to build a layout
that would drop a listing.

Images are loaded directly from MinisGallery. D&D and Icons of the Realms are trademarks of Wizards of the Coast.
