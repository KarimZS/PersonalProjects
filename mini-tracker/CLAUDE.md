# Mini Tracker: rules for changes

Real users' collections live in production (Railway Postgres, plus guests' browser storage).
**No change may lose, orphan or silently rewrite user data.** Check every change against the rules below before
pushing; `main` auto-deploys to production.

## User data

- **Mini keys are permanent.** Collections are stored by `<set id>/<mini id>` (built in `scripts/scrape.py`).
  - Never change how set ids or mini ids are derived.
  - `data/published-keys.txt` lists every key ever shipped. It is append-only: never edit or delete lines.
  - The scraper refuses to write data that drops a published key, and `server.js` refuses to start
    (so Railway keeps the previous deploy). Don't bypass either check.
  - **MinisGallery mistakes** are fixed in `data/corrections.json` → `overrides` (display fields only: number, name,
    rarity, size, image, plus a `note` with the source). Keys never change for a correction. Apply without re-scraping:
    `python3 scripts/scrape.py --apply-corrections`.
  - **When MinisGallery renumbers/renames a mini**, its scraped key changes and the scraper refuses to run. Add an
    `aliases` entry (new scraped key → existing published key) so the mini keeps its key. Never drop the old key.
- **The release layout is display only.** `data/organization.json` (built by `scripts/organize.py`) groups listings
  into releases, product sets and promos, and marks listings that are one mini. Never move or merge collection data
  to match it: a mini shown once reads the highest count across its keys and writes to all of them.
- **Migrations are additive only.** Add new files in `migrations/` (`002_…sql`, …). Never edit an applied migration,
  and never `DROP`/`RENAME` a table or column or `TRUNCATE`. Shape changes go through add-new-column → backfill →
  switch reads → (leave the old one). Each migration runs in a transaction.
- **The server never deletes collection rows except on explicit user action:** setting a mini to 0 owned and not
  wishlisted, or deleting the account. Unknown or retired keys are ignored on write, never deleted.
- **Browser storage keys are permanent:** `dnd-mini-tracker:v1` (guest collection), `dnd-mini-tracker:ui` and
  `mini-tracker:custom` (guest "My minis", with photos). The first two keep the app's old name on purpose. Renaming
  any of them would wipe guests' data.
- **Minis users add themselves** live in the `custom_minis` table (migration 002; never drop or truncate it). A row
  is deleted only when its owner deletes it or deletes the account. Guest minis leave the browser only after the
  server has accepted them.
- **Upcoming sets** (release date ahead, not in `ready` in `data/organization.json`) are hidden and uncounted by the
  app but stay in the data with valid keys. Never drop them from the data.
- **Export format** (`{ owned, wish }` keyed by mini key) must stay importable. Old exports must keep working.
- **Don't reset or recreate** the Railway Postgres service or its volume, and don't change `DATABASE_URL`
  to a different database, without an explicit request and a verified backup.

## Before pushing

1. `node -e "require('vm').createScript(require('fs').readFileSync('public/app.js','utf8'))"` (syntax check),
   then start the server (`npm start`); it validates published keys on boot.
2. For data or scraper changes: compare the keys against `data/published-keys.txt`. None may be missing.
3. Run the browser tests against a throwaway local Postgres:
   `TEST_DATABASE_URL=postgres://… NODE_PATH=$(npm root -g) node tests/run.js` (needs Playwright installed globally).
   They cover accounts and sync (signup, login, edit, reload, logout), guest mode, search, menus, both layouts,
   linked minis, the batched grid and admin backups. Add checks there for new features; keep tests in the repo.
   `--perf` also prints phone-speed timings.
4. After deploying, confirm `/health` and `/api/me` respond on production.

## Deploy

Railway service `PersonalProjects` in project `robust-spontaneity`: Root Directory `/mini-tracker`, Watch Paths
`/mini-tracker/**`, health check `/health`, `DATABASE_URL=${{Postgres.DATABASE_URL}}`. Pushing to `main` deploys.
