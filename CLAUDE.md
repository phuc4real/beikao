# CLAUDE.md

This file provides guidance to Claude Code and contributors when working in this repository.

## Current state

Beikao is a multiplayer **Bài cào** (Vietnamese 3-card game) SPA served by a single **Cloudflare Worker** (Static Assets + API + WebSockets, all same-origin):
- Per-room **Durable Object** (`cloudflare/src/roomDO.ts`) holds `GameAuthority`, connected WebSockets, private deck/PIN storage, and alarm-multiplexed round/bot timers.
- **LobbyDO** (`cloudflare/src/lobbyDO.ts`) fans out live public room-browser change pings.
- **Cloudflare D1** (`cloudflare/src/d1.ts`) stores durable player wallets/stats and the active room directory.
- **Frontend**: React 18 + Vite + TypeScript + Tailwind + Zustand + Three.js / React Three Fiber (`src/components/table3d/` with 2D fallback), custom 1930s Art Deco SVG icons (`src/components/Icons.tsx`), optimized WebP card backs / PBR felt & mahogany textures / 1930s portraits (`public/assets/`), and a hybrid MP3 + Web Audio engine (`src/utils/sound.ts`).
- `npm run typecheck`, `npm run cf:typecheck`, `npm run lint`, `npm run test` (68 tests), and `npm run build` all pass cleanly.
- Deploys go through **Cloudflare Workers Builds** (production branch `main`). Run `npx wrangler d1 migrations apply beikao --remote` before deploying schema changes.

Core documentation (keep consistent with the code):
- **`README.md`** — project overview, quick start, scripts, and structure.
- **`docs/GDD.md`** — Game Design Document (rules, economy, modes, UI).
- **`docs/TDD.md`** — Technical Design Document (architecture, protocol, engine API, fairness).
- **`cloudflare/README.md`** — Cloudflare Workers / DO / D1 local dev & deployment guide.

## Commands

```bash
npm run dev          # Vite + HMR; proxies /api (+ WS) → WORKER_ORIGIN (default http://127.0.0.1:8787)
npm run build        # tsc -b && vite build → dist/ (the SPA the Worker serves)
npm run test         # vitest run (single run)
npm run typecheck    # tsc -b --noEmit
npm run cf:typecheck # typecheck cloudflare/ (separate from tsc -b)
npm run lint         # eslint .
npm run cf:dev       # Worker + Durable Objects + local D1, serving dist/
npm run cf:deploy    # wrangler deploy
npx vitest run src/features/cao/hand.test.ts   # single test file

# First time / after a D1 schema change:
npx wrangler d1 migrations apply beikao --local
```

## Code map

- **`src/features/cao/`** — pure, deterministic, I/O-free **game engine** (cards, deck/shuffle, hand evaluation, `compareHands`, settlement) + co-located `*.test.ts`.
- **`src/features/room/`** — `authority.ts` (`GameAuthority`: state machine + intention validation, runs server-side inside `RoomDO`), `fairness.ts` (SHA-256 commit–reveal), `presets.ts` (quick rule presets), and `types.ts`.
- **`src/network/protocol/messages.ts`** — Zod schemas for client→server intentions and typed server→client messages (shared verbatim between client and `RoomDO`).
- **`src/network/cf/`** — same-origin Cloudflare client (`apiClient.ts`, `auth.ts`, `protocol.ts`, `rooms.ts`, `profile.ts`).
- **`src/app/`** — `session/cloudflareSession.ts` (WebSocket transport + auto-reconnect + `PING`/`PONG` heartbeat), `store/store.ts` (Zustand bridge between React and session), `hooks.ts`.
- **`cloudflare/`** — Worker router (`worker.ts`), `roomDO.ts`, `lobbyDO.ts`, `botRunner.ts` (CSPRNG server-side bots), `auth.ts` (HMAC signed anonymous tokens), `d1.ts`, `stats.ts`, and `migrations/` (`0001_init.sql`, `0002_room_pin.sql`). Imports `@/` from `src/` verbatim via root `tsconfig.json` `paths`.
- **`src/pages/` & `src/components/`** — `HomePage` (cinematic left-editorial menu + lazy `HomeBackdrop3D`, modals for Create/Join/Browse/Profile/Rules/Appearance) and `RoomPage` → `GameTable` (unified table for `LOBBY` / `BETTING` / `DEALING` / `REVEAL`).
  - `src/components/table3d/` — 3D Art Deco salon (`TableScene3D`, `CardTable3D`, `SalonRoom3D`, `PlayerHand3D`, `Seat3D`, `DeckShoe3D`, `PlaqueStack3D`, `SweepingCards3D`, `CameraRig3D`, `spring.ts`, `textures.ts`).
  - `src/components/cards/` — `CardBack` (gilded WebP backs with inline SVG fallback), `TableCard` (midpoint face-swap flip).
  - `src/components/Avatar.tsx` — 1930s Shanghai oil-painting portraits for all players (exact match for signature bots, deterministic FNV-1a pick for everyone else, initial fallback).
  - `src/utils/sound.ts` + `src/hooks/useGameAudio.ts` — hybrid streaming MP3 BGM (`menu` / `lobby` / `table` / `party` with crossfades, in-room gain reduction, tab-visibility pause, single-track lock) + decoded MP3 Win/Lose/Ba Tiên stingers + Web Audio foley (with offline synth fallback).
  - `src/config/animation.ts` (`ANIM`) — single source of truth for animation & UX pacing, published to CSS via `applyAnimationVars()` in `main.tsx`.

## Domain rules that are easy to get wrong

- **Score ("nút")** = last digit of the 3-card sum (`sum % 10`). Points: A=1, 2–10 face value, **J/Q/K = 10**. Score **9 = "cào"** (best), **0 = "bù"** (worst).
- **"Ba tiên"** (three face cards J/Q/K) is an **automatic win that beats any numeric score** — handle as a separate tier before comparing scores.
- **Tie-break on equal score is by SUIT rank, not card rank**: **♦ > ♥ > ♣ > ♠**, with **A♦** the single strongest card. Compare each hand's strongest card where suit dominates rank (one 52-card deck → always a unique winner, no true pushes).
- **Money is integer chip units everywhere** — never floats. Use `Math.floor` for bonus multipliers; format with `vi-VN` grouping via `src/utils/money.ts`.
- **Deck capacity**: one 52-card deck. Validate `3 * playerCount <= 52` before dealing (UI supports 2–16 players).
- **Typography**: Vietnamese text always uses **Be Vietnam Pro** (`@fontsource/be-vietnam-pro`); **Playfair Display** is for the Latin `"BEIKAO"` wordmark only.

## Architecture invariants

- **The cái (dealer) is a real participant, not the authority.** The server (`RoomDO`) holds the deck/RNG and persists `{state, secrets}` to DO storage on every commit.
- **Authority/engine code must never branch on `isHost` / `isCai` for dealing or RNG.**
- **Clients send intentions, never results.** Wallet credits (`/api/wallet/*`) and `SYNC_WALLET` are keyed strictly to the verified HMAC token `uid`.
- **Hidden hands & deck/PIN secrets never leak to clients before `REVEAL`** (during `DEALING`, `myCards` is personalized per socket only; `BLIND_BETS` masks opponents' bet amounts server-side).
- **The server owns time.** Deadlines (`endsAt`) and bot turns are scheduled via `RoomDO` alarms.
- **Bots are never promoted to cái and are excluded from D1 wallet/stats writes.**

## Toolchain & test gotchas

- Strict TypeScript (`noUncheckedIndexedAccess`), ESLint, Tailwind, Vitest, Wrangler.
- Never use `Math.random()` for game shuffling or bot RNG — use Web Crypto (`crypto.getRandomValues`).
- **Vitest `crypto.subtle` gotcha:** tests that call `beginRound` or SHA-256 digests (`fairness.test.ts`, `authority.test.ts`) must start with `// @vitest-environment node`, and drive async round transitions by polling `status === 'BETTING'` rather than fixed `setTimeout` sleeps.
- When extending gameplay, update `src/features/cao/` + tests first, then `src/features/room/authority.ts`, then protocol/UI, and keep `docs/GDD.md` and `docs/TDD.md` in sync.

## Not yet built

Rotating cái (round-robin dealer per round), full vi/en i18n (UI is Vietnamese), email/OAuth identity upgrade, and custom-domain cutover (currently on `workers.dev`; uncomment `[routes]` in `wrangler.toml`).
