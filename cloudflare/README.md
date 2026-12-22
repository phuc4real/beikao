# Cloudflare backend (Workers + Durable Objects + D1)

Operational guide for Beikao's Cloudflare backend (see `../docs/TDD.md` for architecture details). One Worker serves the SPA (Static Assets) **and** the API/WS, so everything is same-origin.

```
cloudflare/
  src/worker.ts     Router: /api/* + WS upgrades; else → static assets (SPA fallback)
  src/roomDO.ts     RoomDO — GameAuthority + WebSocket set + alarm-multiplexed timers
  src/lobbyDO.ts    LobbyDO — live room-browser change pings
  src/botRunner.ts  CSPRNG server-side Bot AI action planner
  src/auth.ts       Signed-token (HMAC) mint/verify — the anonymous identity
  src/d1.ts         Profiles (durable balances/stats/wallet) + room directory
  src/stats.ts      roundResults() — per-player settle rows for D1
  migrations/       D1 (SQLite) schema (0001_init.sql, 0002_room_pin.sql)
```

The engine/authority/protocol are reused **verbatim** from `../src/` (imported as
`@/…`; esbuild resolves the alias via the root `tsconfig.json` `paths`). There is
no bundle step — re-running anything after an engine change is unnecessary.

## Local development

```bash
# First time — local secrets (AUTH_SIGNING_KEY, required by the Worker):
cp .dev.vars.example .dev.vars

# First time / after a schema change — apply D1 migrations to the LOCAL db:
npx wrangler d1 migrations apply beikao --local

# Run the Worker + DOs + local D1, serving the built SPA:
npm run build            # produces dist/ (the Static Assets the Worker serves)
npm run cf:dev           # wrangler dev  → http://127.0.0.1:8787

# Typecheck the Worker (separate from the app's tsc -b):
npm run cf:typecheck
```

`AUTH_SIGNING_KEY` has no fallback: without it, auth requests fail with
`AUTH_SIGNING_KEY is required`. Locally it comes from `.dev.vars` (gitignored, one
per checkout/worktree); set a real secret for deploys (below).

### UI iteration with HMR (Vite → Worker proxy)

`cf:dev` serves the *built* `dist/`, so there's no hot reload. For fast UI work,
run Vite and let it proxy `/api` (REST + the room/lobby WebSockets) to a Worker —
the SPA is same-origin, so a dev proxy is how you point it anywhere:

```bash
# terminal 1 — the backend (Worker + DOs + local D1):
npm run cf:dev
# terminal 2 — Vite + HMR, proxying /api → http://127.0.0.1:8787 (the default):
npm run dev
# …or point the proxy at the deployed Worker instead of a local one:
WORKER_ORIGIN=https://beikao.<subdomain>.workers.dev npm run dev
```

The proxy target is `WORKER_ORIGIN` (default `http://127.0.0.1:8787`), configured
in `vite.config.ts`. No client code/env change is needed — the browser talks to
Vite's origin and Vite forwards `/api` (with `ws: true`) to the Worker.

## One-time Cloudflare setup (before the first real deploy)

1. **Create the D1 database** and paste the id into `wrangler.toml` (`database_id`):
   ```bash
   npx wrangler d1 create beikao
   ```
2. **Set the signing secret** (Worker → Settings → Variables, or):
   ```bash
   npx wrangler secret put AUTH_SIGNING_KEY
   ```
3. **Workers Builds deploy command** — update it (dashboard) to apply migrations
   before deploying:
   ```
   npx wrangler d1 migrations apply beikao --remote && npx wrangler deploy
   ```

The SPA has no env vars — it's same-origin, so the client derives the API/WS URLs
from `window.location`.

## Going live

1. **Point the custom domain** at the Worker (uncomment the `[routes]` block in
   `wrangler.toml`; the domain must be on Cloudflare). Verify `wss://…/api/room/:code`
   works over the real domain.
2. **Verify** on the live Worker: create/join, a full round (including Bots & PIN rooms),
   wallet top-up/daily gift, the room browser, and reconnect after a reload.
