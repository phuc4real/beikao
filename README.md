# Beikao · 三張 — Multiplayer Bài Cào

![Beikao — 1930s Shanghai Grand Gambling Salon](./public/og-cover.jpg)

A browser-based multiplayer **[Bài cào](https://vi.wikipedia.org/wiki/B%C3%A0i_c%C3%A0o)** (Vietnamese 3-card game) styled after a **1930s Shanghai / Hong Kong Art Deco Grand Gambling Salon × Vietnamese Lacquer & Gold**.

Built as a same-origin **React + Three.js** SPA served by a single **Cloudflare Worker**, backed by **Durable Objects** (one per room for the server-authoritative game engine, WebSocket fan-out, Bot AI, and round alarms) and **Cloudflare D1** (durable player balances, stats, and live room directory).

---

## Features

- **Real-time 3D Art Deco Salon + 2D Fallback:** Interactive Three.js / React Three Fiber table with seamless wool baize & mahogany PBR textures, spring-physics card peel/flip (`1`/`2`/`3` & drag-to-peel), Macau casino plaque stacks, dynamic camera framing, and a 1-click toggle to a lightweight 2D table.
- **Vietnamese Lacquer & Gold Aesthetics:** Three selectable gilded card backs (**Trống Đồng**, **Phượng Hoàng**, **Hoa Sen**), custom 1930s Art Deco SVG iconography, and oil-painting 1930s Shanghai character portraits for every player and bot.
- **Two Classic Modes + Party Mode:**
  - **Cào Cái:** Players bet against a real player serving as the *Cái* (dealer), with Rebet/2× controls and optional Cào 9 / Ba Tiên bonus payouts.
  - **Cào Rùa:** Equal-ante shared pot — highest hand sweeps the table.
  - **Tiệc Thần Bài (Party Mode):** Fair server-rolled round modifiers (*Cào Chín ×2*, *Ba Tiên ×2*, *Siêu Tốc 8s*, *Ván Kín — Ẩn Cược*, *Lật Nhanh 20s*).
- **Server-Side Bot AI:** Practice solo or fill seats anytime with up to 6 CSPRNG-driven 1930s Shanghai personas (*Hứa Văn Cường*, *Đinh Lực*, *Phùng Trình Trình*, *Cao Tiến*, etc.) running inside `RoomDO` via alarm multiplexing.
- **Provably-Fair Commit–Reveal Deck:** Before betting opens, the server publishes `SHA-256(hostSeed)`; players contribute entropy seeds; after Reveal, any client can re-derive and verify the exact deal order via the in-game fairness badge.
- **Hybrid 1930s Jazz Audio Engine:** Streaming scene-aware BGM (2-track Shanghai lounge menu playlist, tense table groove, upbeat Party Swing) with crossfades, automatic in-room volume ducking, tab-visibility pause, decoded orchestral/jazz Win/Lose/Ba Tiên stingers, and low-latency procedural Web Audio foley (with full offline synth fallback).
- **Multiplayer Polish:** Live public room browser, optional 4-digit PIN-locked private rooms, spectator mode (seat↔watch switching between rounds), host moderation (kick / transfer Cái), table slam & quick callouts, WebSocket RTT latency badge, reconnect-after-reload, and IndexedDB round history.

---

## Quick Start

### Prerequisites
- Node.js 20+
- npm 10+

### Run Full-Stack Locally (Worker + Durable Objects + Local D1)

```bash
npm install
cp .dev.vars.example .dev.vars                    # Local AUTH_SIGNING_KEY (first time)
npm run build                                     # Build SPA to dist/
npx wrangler d1 migrations apply beikao --local   # Apply D1 schema locally (first time)
npm run cf:dev                                    # http://127.0.0.1:8787
```

No client environment variables are required — the SPA is same-origin and derives all REST/WebSocket URLs from `window.location`.

### Fast UI Development (Vite HMR → Local Worker Proxy)

```bash
# Terminal 1 — Cloudflare Worker backend (:8787)
npm run cf:dev

# Terminal 2 — Vite HMR dev server proxying /api (+ WS) to :8787
npm run dev
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR (proxies `/api` to `WORKER_ORIGIN`, default `http://127.0.0.1:8787`). |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/`. |
| `npm run preview` | Preview the built `dist/` bundle locally. |
| `npm run test` | Run the Vitest unit test suite once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test:cov` | Run Vitest with coverage report. |
| `npm run typecheck` | Type-check the frontend (`tsc -b --noEmit`). |
| `npm run cf:typecheck` | Type-check the Cloudflare Worker (`cloudflare/`). |
| `npm run lint` | Run ESLint across the repository. |
| `npm run cf:dev` | Run local Worker + Durable Objects + D1 serving `dist/`. |
| `npm run cf:deploy` | Deploy Worker, Durable Objects, and Static Assets via Wrangler. |

Run a single test file:
```bash
npx vitest run src/features/cao/hand.test.ts
```

---

## Architecture

```text
Browser (React 18 + R3F 3D + Zustand)
   │  Same-origin HTTPS + WebSocket (/api/room/:code, /api/lobby)
   ▼
Cloudflare Worker (cloudflare/src/worker.ts)
   ├── Static Assets ──► dist/ (SPA, WebP textures/avatars, MP3 BGM/stingers)
   ├── RoomDO        ──► GameAuthority (reused verbatim from src/features/room/)
   │                     + WebSockets + Bot AI + Alarm-driven timers
   ├── LobbyDO       ──► Live public room-directory change broadcasts
   └── Cloudflare D1 ──► Durable player wallets, stats, and room listings
```

## Project Structure

```text
├── src/
│   ├── features/cao/        # Pure, deterministic 3-card engine + unit tests
│   ├── features/room/       # Server-authoritative GameAuthority, fairness, presets
│   ├── features/history/    # IndexedDB round history persistence
│   ├── network/             # Zod protocol schemas & same-origin Cloudflare client
│   ├── app/                 # Router, Zustand store, CloudflareSession
│   ├── pages/               # HomePage & RoomPage
│   ├── components/          # HUD, modals, 2D table, and table3d/ (R3F 3D salon)
│   ├── hooks/               # Audio observer, room directory, desktop hotkeys
│   └── utils/               # Hybrid audio engine, prefs, crypto, money formatting
├── cloudflare/
│   ├── src/                 # Worker router, RoomDO, LobbyDO, BotRunner, Auth, D1
│   ├── migrations/          # SQLite D1 migrations (0001_init.sql, 0002_room_pin.sql)
│   └── README.md            # Cloudflare setup & deployment runbook
├── public/
│   ├── assets/              # Optimized WebP card backs, PBR textures, 1930s portraits
│   ├── audio/               # Normalized MP3 BGM tracks & Win/Lose/Ba Tiên stingers
│   └── og-cover.jpg         # 1200×630 OpenGraph key art
└── docs/
    ├── GDD.md               # Game Design Document (rules, modes, economy)
    └── TDD.md               # Technical Design Document (architecture, protocol, fairness)
```

---

## Documentation

- [docs/GDD.md](./docs/GDD.md) — Game rules (nút, cào 9, ba tiên, suit tie-break `♦ > ♥ > ♣ > ♠`), modes, and economy.
- [docs/TDD.md](./docs/TDD.md) — System architecture, WebSocket protocol, provably-fair scheme, and invariants.
- [cloudflare/README.md](./cloudflare/README.md) — Local Worker workflow, D1 migrations, secrets, and production deployment.
- [CLAUDE.md](./CLAUDE.md) — Contributor & AI-agent codebase orientation.

---

> Virtual chips only — play money for entertainment, not real-money gambling.
