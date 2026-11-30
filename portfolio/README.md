# Portfolio

The personal site at **www.karimzsoliman.com**: a single static page (experience, how I work, education, hobbies, contact) served by a tiny Node
server with no dependencies.

## Editing

All content is in `public/index.html`. Styles are in `public/style.css` (colors from UW purple and gold, and Wake
Forest old gold and black). `public/site.js` adds the theme toggle, scroll-in and the terminal animation; the page
works without it. Fonts (Bricolage Grotesque, JetBrains Mono) are self-hosted in `public/fonts/` under the SIL OFL.

## Security

- No dependencies, no cookies, no third-party scripts, fonts or analytics. The one script is first-party.
- Every response has a strict Content-Security-Policy (first-party only, no inline scripts or styles), HSTS, `nosniff`,
  `X-Frame-Options: DENY`, a locked-down Permissions-Policy and cross-origin isolation headers.
- Files are loaded into memory at startup and served from that map, so request paths never touch the filesystem.
- Only `GET` and `HEAD` are accepted.
- `/.well-known/security.txt` says how to report a problem.

## Run locally

```sh
npm start        # http://localhost:3000
npm test         # starts the server and checks routes, headers and redirects
```

| Env var | Purpose |
| --- | --- |
| `PORT` | Port to listen on (default 3000). Railway sets it. |
| `CANONICAL_HOST` | Optional. A bare domain; requests to `www.` + this host are redirected to it. Unset in production. |

## Deploying

The site lives at `www.karimzsoliman.com` (a CNAME to Railway, in Squarespace DNS). The bare `karimzsoliman.com`
is redirected to `www` by Squarespace domain forwarding, so it never reaches this server. `minis.` is a separate service.


A Railway service with **Root Directory** `/portfolio` and **Watch Paths** `/portfolio/**`, healthcheck `/health`.
