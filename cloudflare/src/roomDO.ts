// Room Durable Object (cloudflare_migration_plan.md §5) — one instance per room
// code (idFromName(code)). It owns the GameAuthority, the live WebSocket set, and
// the betting-deadline alarm. This is the structural win of the migration: the
// authority and its state live in the SAME isolate, so there is no function↔DB
// round trip per intention (the ~1.3s Supabase cost), and the DO serializes all
// mutations — the OCC version/retry loop, the presence reporter election, and the
// pg_cron tick all disappear (see the plan's "what we delete" table).
//
// The engine + authority + protocol are reused VERBATIM from src/ (imported via
// the `@/` alias; wrangler bundles them). The authority already routes all output
// through callbacks and keeps hidden hands out of RoomState until REVEAL, so this
// file just wires those callbacks to WebSocket sends and persists on each commit.

import { GameAuthority, type AuthorityCallbacks, type AuthoritySecrets } from '@/features/room/authority';
import { DEFAULT_CONFIG, type CalloutMsg, type ReactionMsg, type RoomState, type TableSlamMsg } from '@/features/room/types';
import { CALLOUTS, intentionSchema, REACTIONS, type CalloutId, type Intention } from '@/network/protocol/messages';
import type { ClientFrame, ServerFrame } from '@/network/cf/protocol';
import { signingKey, verifyToken } from './auth';
import { planBotActionsForPhase, type BotAction } from './botRunner';
import { deleteDirectory, fetchWallet, getOrCreateProfile, recordRoundResult, upsertDirectory } from './d1';
import { hasBotParticipant, roundResults } from './stats';
import type { Env } from './worker';

/** Persisted DO storage shape — lossless rehydration after eviction (plan §5.2a). */
interface Persisted {
  code: string;
  state: RoomState;
  secrets: AuthoritySecrets;
  createdAt: string;
  isPublic: boolean;
  roomName: string | null;
  /** When the last socket closed (epoch ms), for the empty-room grace; null while occupied. */
  emptySince: number | null;
  /** Scheduled server-side bot actions, multiplexed into the single DO alarm slot. */
  botQueue?: BotAction[];
  /** Optional 4-digit room PIN (STRICTLY private — never placed in RoomState). */
  pin?: string | null;
}

/** How long an empty room lingers before the DO cleans itself up (replaces reapEmptyRooms). */
const EMPTY_GRACE_MS = 30_000;
const SLAM_COOLDOWN_MS = 3_000;
const CALLOUT_COOLDOWN_MS = 2_000;
const CLOSE_KICKED = 4003;
const CLOSE_PIN_REQUIRED = 4005;
const PIN_RE = /^\d{4}$/;
const ALLOWED_EMOJIS = new Set<string>(REACTIONS);
const CALLOUT_TEXT = new Map<string, string>(CALLOUTS.map((c) => [c.id, c.text]));

export class RoomDO {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;

  private code: string | null = null;
  private auth: GameAuthority | null = null;
  /** Open sockets → the verified player id ('' until the socket's HELLO). */
  private readonly conns = new Map<WebSocket, string>();

  private isPublic = true;
  private roomName: string | null = null;
  private createdAt = '';
  private emptySince: number | null = null;
  /** Digest of last directory row written to D1, avoiding write/notify storms on CHAT/FLIP_CARD/PLACE_BET. */
  private lastDirKey = '';
  private pin: string | null = null;
  private botQueue: BotAction[] = [];
  private readonly lastSlamAt = new Map<string, number>();
  private readonly lastCalloutAt = new Map<string, number>();

  /** Serializes mutating frames: the authority's beginRound awaits a SHA-256
   *  digest, so without this a concurrent intent could interleave mid-deal. */
  private tail: Promise<void> = Promise.resolve();

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;
  }

  // ── entry points ──────────────────────────────────────────────────────────

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    // /api/room/:code → capture the code so the DO knows its own room.
    const code = decodeURIComponent(url.pathname.slice('/api/room/'.length).split('/')[0] ?? '');
    if (code) this.code = code;

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.conns.set(server, '');
    this.emptySince = null;
    server.addEventListener('message', (e) => {
      // Fast-path heartbeat PING outside enqueue() so D1 writes never inflate RTT.
      if (typeof e.data === 'string' && e.data.includes('"PING"')) {
        try {
          const parsed = JSON.parse(e.data) as { t?: string; ts?: unknown };
          if (parsed.t === 'PING' && typeof parsed.ts === 'number') {
            this.send(server, { t: 'PONG', ts: parsed.ts });
            return;
          }
        } catch {
          /* fall through to normal handler */
        }
      }
      this.enqueue(() => this.onMessage(server, e));
    });
    server.addEventListener('close', () => this.enqueue(() => this.onClose(server)));
    server.addEventListener('error', () => this.enqueue(() => this.onClose(server)));

    return new Response(null, { status: 101, webSocket: client });
  }

  /** Betting-deadline close, bot actions, and/or empty-room cleanup. */
  async alarm(): Promise<void> {
    await this.enqueue(async () => {
      await this.ensureLoaded();
      if (!this.auth) return;

      if (this.conns.size === 0 && this.emptySince != null && Date.now() - this.emptySince >= EMPTY_GRACE_MS) {
        await this.cleanup();
        return;
      }

      const now = Date.now();
      const prevStatus = this.auth.getState().status;
      const wasLive = prevStatus === 'BETTING' || prevStatus === 'DEALING';

      // Execute due bot actions for the active round first.
      const currentRound = this.auth.getState().round?.roundNumber ?? null;
      const dueBots: BotAction[] = [];
      const futureBots: BotAction[] = [];
      for (const act of this.botQueue) {
        if (currentRound === null || act.roundNumber !== currentRound) continue;
        if (act.at <= now) dueBots.push(act);
        else futureBots.push(act);
      }
      this.botQueue = futureBots;

      for (const act of dueBots) {
        await this.auth.submit(act.botId, act.intention);
      }

      const acted = this.auth.tickDeadline(now); // → closeBetting or forceRevealAll
      const nextStatus = this.auth.getState().status;
      if (nextStatus !== prevStatus) {
        this.replanBotsForStatus(nextStatus, now);
      }
      if (acted || dueBots.length > 0) await this.recordIfSettled(wasLive);
      await this.afterMutation();
    });
  }

  // ── frame handling ──────────────────────────────────────────────────────────

  private async onMessage(ws: WebSocket, event: MessageEvent): Promise<void> {
    let frame: ClientFrame;
    try {
      frame = JSON.parse(typeof event.data === 'string' ? event.data : '') as ClientFrame;
    } catch {
      return;
    }
    switch (frame.t) {
      case 'HELLO':
        return this.onHello(ws, frame);
      case 'INTENT':
        return this.onIntent(ws, frame.intention);
      case 'REACTION':
        return this.onReaction(ws, frame.emoji);
      case 'TABLE_SLAM':
        return this.onTableSlam(ws);
      case 'CALLOUT':
        return this.onCallout(ws, frame.id);
      case 'LEAVE':
        return this.onLeave(ws, !!frame.permanent);
    }
  }

  private async onHello(ws: WebSocket, f: Extract<ClientFrame, { t: 'HELLO' }>): Promise<void> {
    const payload = await verifyToken(f.token, signingKey(this.env.AUTH_SIGNING_KEY));
    if (!payload) {
      this.send(ws, { t: 'SERVER', msg: { v: 1, type: 'ERROR', code: 'NOT_ALLOWED', reason: 'Phiên không hợp lệ' } });
      try {
        ws.close(1008, 'bad token');
      } catch {
        /* already closing */
      }
      return;
    }
    const playerId = payload.uid;
    this.conns.set(ws, playerId);

    await this.ensureLoaded();
    if (!this.auth) {
      if (f.role !== 'host') {
        this.send(ws, { t: 'SERVER', msg: { v: 1, type: 'ERROR', code: 'BAD_STATE', reason: 'Phòng không tồn tại' } });
        try {
          ws.close(4004, 'no room'); // app close code: fatal, the client must not reconnect-loop
        } catch {
          /* already closing */
        }
        return;
      }
      await this.createRoom(playerId, f);
    } else {
      // Enforce optional 4-digit room PIN for newcomers (seated players bypass PIN on F5 reload).
      const alreadySeated = this.auth.getState().players.some((p) => p.id === playerId);
      if (this.pin !== null && !alreadySeated && f.pin !== this.pin) {
        const wrong = !!f.pin;
        this.send(ws, {
          t: 'SERVER',
          msg: {
            v: 1,
            type: 'ERROR',
            code: wrong ? 'WRONG_PIN' : 'PIN_REQUIRED',
            reason: wrong ? 'Sai mã PIN phòng' : 'Phòng này yêu cầu mã PIN 4 số',
          },
        });
        try {
          ws.close(CLOSE_PIN_REQUIRED, 'pin required');
        } catch {
          /* already closing */
        }
        return;
      }
      await this.runIntent(playerId, { type: 'JOIN', name: f.name, spectator: f.spectator });
    }

    // WELCOME to this socket, then the personalized current state (covers an
    // idempotent rejoin and attaches `myCards` during DEALING for this uid only).
    // `createRoom()` suppresses the pre-WELCOME broadcast so the host receives
    // exactly one WELCOME followed by one STATE.
    this.send(ws, { t: 'SERVER', msg: { v: 1, type: 'WELCOME', playerId, roomId: this.code ?? '' } });
    if (this.auth) this.send(ws, { t: 'STATE', state: this.auth.getStateFor(playerId) });
  }

  private async onIntent(ws: WebSocket, raw: unknown): Promise<void> {
    const playerId = this.conns.get(ws);
    if (!playerId) return; // must HELLO first
    const parsed = intentionSchema.safeParse(raw);
    if (!parsed.success) {
      this.send(ws, { t: 'SERVER', msg: { v: 1, type: 'ERROR', code: 'BAD_STATE', reason: 'Lệnh không hợp lệ' } });
      return;
    }
    await this.runIntent(playerId, parsed.data);
  }

  private onReaction(ws: WebSocket, emoji: string): void {
    const playerId = this.conns.get(ws);
    if (!playerId || !ALLOWED_EMOJIS.has(emoji) || !this.auth) return;
    const st = this.auth.getState();
    const name =
      st.players.find((p) => p.id === playerId)?.name ?? st.spectators.find((s) => s.id === playerId)?.name ?? 'Người chơi';
    const reaction: ReactionMsg = { id: crypto.randomUUID(), playerId, name, emoji, ts: Date.now() };
    // Relay to ALL sockets incl. the sender (so the client does NOT self-echo).
    this.sendAll({ t: 'REACTION', reaction });
  }

  private onTableSlam(ws: WebSocket): void {
    const playerId = this.conns.get(ws);
    if (!playerId || !this.auth) return;
    const now = Date.now();
    if (now - (this.lastSlamAt.get(playerId) ?? 0) < SLAM_COOLDOWN_MS) return;
    this.lastSlamAt.set(playerId, now);
    const st = this.auth.getState();
    const name =
      st.players.find((p) => p.id === playerId)?.name ?? st.spectators.find((s) => s.id === playerId)?.name ?? 'Người chơi';
    const slam: TableSlamMsg = { id: crypto.randomUUID(), playerId, name, ts: now };
    this.sendAll({ t: 'TABLE_SLAM', slam });
  }

  private onCallout(ws: WebSocket, id: CalloutId): void {
    const playerId = this.conns.get(ws);
    if (!playerId || !this.auth) return;
    const text = CALLOUT_TEXT.get(id);
    if (!text) return;
    const now = Date.now();
    if (now - (this.lastCalloutAt.get(playerId) ?? 0) < CALLOUT_COOLDOWN_MS) return;
    this.lastCalloutAt.set(playerId, now);
    const st = this.auth.getState();
    const name =
      st.players.find((p) => p.id === playerId)?.name ?? st.spectators.find((s) => s.id === playerId)?.name ?? 'Người chơi';
    const callout: CalloutMsg = { id: crypto.randomUUID(), playerId, name, calloutId: id, text, ts: now };
    this.sendAll({ t: 'CALLOUT', callout });
  }

  private async onLeave(ws: WebSocket, permanent: boolean): Promise<void> {
    const playerId = this.conns.get(ws);
    if (!playerId || !this.auth) return;
    if (permanent) {
      const wasLive = this.auth.getState().status === 'BETTING' || this.auth.getState().status === 'DEALING';
      this.auth.leave(playerId); // frees the seat; promotes a new human cái or auto-flips/settles mid-DEALING
      if (!this.auth.hasHumanPlayers()) {
        await this.cleanup();
        return;
      }
      await this.recordIfSettled(wasLive);
    } else {
      this.disconnectIfLastSocket(playerId);
    }
    await this.afterMutation();
  }

  private async onClose(ws: WebSocket): Promise<void> {
    const playerId = this.conns.get(ws);
    this.conns.delete(ws);
    if (playerId && this.auth) this.disconnectIfLastSocket(playerId);
    if (this.conns.size === 0 && this.emptySince == null) this.emptySince = Date.now();
    if (this.auth) await this.afterMutation();
  }

  // ── room operations ─────────────────────────────────────────────────────────

  private async createRoom(hostId: string, f: Extract<ClientFrame, { t: 'HELLO' }>): Promise<void> {
    const config = { ...DEFAULT_CONFIG, ...(f.config ?? {}) };
    this.auth = new GameAuthority({
      roomId: this.code ?? '',
      hostId,
      hostName: f.name,
      config,
      useTimers: false,
      callbacks: this.callbacks(),
    });
    const balance = await getOrCreateProfile(this.env.DB, hostId, f.name, config.startingBalance);
    this.auth.setBalance(hostId, balance, false); // onHello sends WELCOME + STATE right after
    const initialBots = Math.min(3, Math.max(0, Math.floor(f.initialBots ?? 0)));
    for (let i = 0; i < initialBots; i++) {
      this.auth.addBotInternal();
    }
    this.isPublic = f.isPublic ?? true;
    this.pin = f.pin && PIN_RE.test(f.pin) ? f.pin : null;
    this.roomName = f.roomName ?? `Bàn của ${f.name}`;
    this.createdAt = new Date().toISOString();
    await this.afterMutation();
  }

  /** Hydrate (if needed), apply one intention, seed durable balance on join, record settled rounds. */
  private async runIntent(playerId: string, intention: Intention): Promise<void> {
    await this.ensureLoaded();
    if (!this.auth) return;

    // Safe in-room wallet sync after top-up (LOBBY or REVEAL only).
    if (intention.type === 'SYNC_WALLET') {
      const st = this.auth.getState();
      if (st.status !== 'LOBBY' && st.status !== 'REVEAL') {
        this.sendToPlayer(playerId, {
          t: 'SERVER',
          msg: { v: 1, type: 'ERROR', code: 'BAD_STATE', reason: 'Chờ hết ván để đồng bộ chip' },
        });
        return;
      }
      if (!st.players.some((p) => p.id === playerId && !p.isBot)) return;
      try {
        const w = await fetchWallet(this.env.DB, playerId);
        if (w != null) {
          this.auth.setBalance(playerId, w.balance);
          await this.afterMutation();
        }
      } catch (err) {
        console.error('[RoomDO] SYNC_WALLET failed', { code: this.code, playerId, err });
      }
      return;
    }

    const prevStatus = this.auth.getState().status;
    const wasLive = prevStatus === 'BETTING' || prevStatus === 'DEALING';

    await this.auth.submit(playerId, intention);

    // If a player/spectator was kicked, close all their sockets with fatal code 4003 so they don't auto-reconnect.
    if (intention.type === 'KICK_PLAYER') {
      const st = this.auth.getState();
      const stillHere =
        st.players.some((p) => p.id === intention.targetId) ||
        st.spectators.some((s) => s.id === intention.targetId);
      if (!stillHere) {
        for (const [sock, uid] of [...this.conns.entries()]) {
          if (uid !== intention.targetId) continue;
          try {
            sock.close(CLOSE_KICKED, 'kicked');
          } catch {
            /* already closing */
          }
          this.conns.delete(sock);
        }
      }
    }

    const nextStatus = this.auth.getState().status;
    if (nextStatus !== prevStatus) {
      this.replanBotsForStatus(nextStatus, Date.now());
    }

    // A fresh seat (JOIN / spectator→player) is seeded from the durable profile,
    // overriding the room default.
    if (intention.type === 'JOIN' || intention.type === 'BECOME_PLAYER') {
      const seat = this.auth.getState().players.find((p) => p.id === playerId);
      if (seat && !seat.isBot) {
        try {
          const balance = await getOrCreateProfile(this.env.DB, playerId, seat.name, this.auth.getState().config.startingBalance);
          this.auth.setBalance(playerId, balance);
        } catch (err) {
          console.error('[RoomDO] getOrCreateProfile failed', { code: this.code, playerId, err });
        }
      }
    }

    await this.recordIfSettled(wasLive);
    await this.afterMutation();
  }

  private replanBotsForStatus(status: RoomState['status'], nowMs: number): void {
    if (!this.auth) return;
    if (status === 'BETTING' || status === 'DEALING') {
      this.botQueue = planBotActionsForPhase(this.auth.getState(), nowMs);
    } else {
      this.botQueue = [];
    }
  }

  /** Write durable balances/stats when a round just settled (DEALING → REVEAL). Skips bot games. */
  private async recordIfSettled(wasLive: boolean): Promise<void> {
    if (!this.auth || !wasLive || this.auth.getState().status !== 'REVEAL') return;
    const st = this.auth.getState();
    if (hasBotParticipant(st)) return;
    try {
      await recordRoundResult(this.env.DB, roundResults(st, this.auth.getDeparted()));
    } catch (err) {
      console.error('[RoomDO] recordRoundResult failed', { code: this.code, err });
    }
  }

  /** Disconnect a player only once their LAST socket has gone (multi-tab safe). */
  private disconnectIfLastSocket(playerId: string): void {
    if (![...this.conns.values()].includes(playerId)) this.auth?.disconnect(playerId);
  }

  // ── persistence, directory, alarm ─────────────────────────────────────────────

  /** Side effects after any state mutation: persist + alarm first, then sync directory if changed. */
  private async afterMutation(): Promise<void> {
    if (!this.auth) return;
    const st = this.auth.getState();
    // Always persist DO state and schedule the alarm even if D1 fails.
    await this.persist();
    await this.scheduleAlarm();
    await this.syncDirectory(st);
  }

  private directoryKey(st: RoomState): string {
    const connected = st.players.filter((p) => p.connected).length;
    return `${this.roomName}|${st.config.mode}|${st.status}|${connected}|${st.config.maxPlayers}|${this.isPublic}|${this.pin !== null ? 1 : 0}`;
  }

  private async syncDirectory(st: RoomState): Promise<void> {
    const key = this.directoryKey(st);
    if (key === this.lastDirKey) return;
    const connected = st.players.filter((p) => p.connected).length;
    try {
      await upsertDirectory(this.env.DB, {
        code: this.code ?? '',
        name: this.roomName,
        mode: st.config.mode,
        status: st.status,
        playerCount: connected,
        maxPlayers: st.config.maxPlayers,
        isPublic: this.isPublic,
        hasPin: this.pin !== null,
        createdAt: this.createdAt,
      });
      this.lastDirKey = key;
      this.notifyLobby();
    } catch (err) {
      console.error('[RoomDO] upsertDirectory failed', { code: this.code, err });
    }
  }

  private async persist(): Promise<void> {
    if (!this.auth || !this.code) return;
    const data: Persisted = {
      code: this.code,
      state: this.auth.getState(),
      secrets: this.auth.getSecrets(),
      createdAt: this.createdAt,
      isPublic: this.isPublic,
      roomName: this.roomName,
      emptySince: this.emptySince,
      botQueue: this.botQueue.length > 0 ? this.botQueue : undefined,
      pin: this.pin,
    };
    await this.ctx.storage.put('room', data);
  }

  /** Lazily resume a persisted room into a warm authority after eviction. */
  private async ensureLoaded(): Promise<void> {
    if (this.auth) return;
    const p = await this.ctx.storage.get<Persisted>('room');
    if (!p) return;
    this.code = p.code;
    this.isPublic = p.isPublic;
    this.roomName = p.roomName;
    this.createdAt = p.createdAt;
    this.emptySince = p.emptySince;
    this.botQueue = p.botQueue ?? [];
    this.pin = p.pin ?? null;
    this.auth = new GameAuthority({
      roomId: p.state.id,
      hostId: p.state.hostId,
      hostName: '',
      snapshot: p.state,
      secrets: p.secrets,
      useTimers: false,
      callbacks: this.callbacks(),
    });
    this.lastDirKey = this.directoryKey(p.state);
  }

  /** Single alarm slot = min(betting/dealing deadline, next bot action, empty-room grace). */
  private async scheduleAlarm(): Promise<void> {
    const st = this.auth?.getState();
    const times: number[] = [];
    if ((st?.status === 'BETTING' || st?.status === 'DEALING') && st.round?.endsAt != null) {
      times.push(st.round.endsAt);
    }
    if (this.botQueue.length > 0) {
      times.push(this.botQueue[0]!.at);
    }
    if (this.conns.size === 0 && this.emptySince != null) times.push(this.emptySince + EMPTY_GRACE_MS);
    if (times.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Math.min(...times));
  }

  /** Room is gone (last seat left, or empty past the grace): wipe storage + directory. */
  private async cleanup(): Promise<void> {
    if (this.code) {
      try {
        await deleteDirectory(this.env.DB, this.code);
      } catch (err) {
        console.error('[RoomDO] deleteDirectory failed', { code: this.code, err });
      }
    }
    this.lastDirKey = '';
    this.notifyLobby();
    await this.ctx.storage.deleteAll();
    this.auth = null;
  }

  private notifyLobby(): void {
    const id = this.env.LOBBY.idFromName('global');
    this.ctx.waitUntil(
      this.env.LOBBY.get(id)
        .fetch('https://lobby/notify', { method: 'POST' })
        .catch((err) => console.warn('[RoomDO] notifyLobby failed', err)),
    );
  }

  // ── socket plumbing ───────────────────────────────────────────────────────────

  private callbacks(): AuthorityCallbacks {
    return {
      // Personalize STATE per socket during DEALING so only the owner receives `round.myCards`.
      broadcast: () => this.sendStateAll(),
      sendTo: (pid, msg) => this.sendToPlayer(pid, { t: 'SERVER', msg }),
    };
  }

  private sendStateAll(): void {
    if (!this.auth) return;
    for (const [ws, uid] of this.conns) {
      if (!uid) continue;
      this.send(ws, { t: 'STATE', state: this.auth.getStateFor(uid) });
    }
  }

  private send(ws: WebSocket, frame: ServerFrame): void {
    try {
      ws.send(JSON.stringify(frame));
    } catch {
      /* socket closing */
    }
  }

  private sendAll(frame: ServerFrame): void {
    const data = JSON.stringify(frame);
    for (const ws of this.conns.keys()) {
      try {
        ws.send(data);
      } catch {
        /* socket closing */
      }
    }
  }

  private sendToPlayer(playerId: string, frame: ServerFrame): void {
    const data = JSON.stringify(frame);
    for (const [ws, id] of this.conns) {
      if (id !== playerId) continue;
      try {
        ws.send(data);
      } catch {
        /* socket closing */
      }
    }
  }

  /** Run mutating work serially so async intents (beginRound's digest) can't interleave. */
  private enqueue(fn: () => Promise<void>): Promise<void> {
    this.tail = this.tail.then(fn).catch((err) => {
      console.error('[RoomDO] queued op failed', { code: this.code, err });
    });
    return this.tail;
  }
}
