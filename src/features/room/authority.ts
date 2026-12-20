import {
  createDeck,
  dealFromDeck,
  deckCanSeat,
  evaluateHand,
  settleCaoCai,
  settlePot,
  shuffle,
  type CaoCaiCon,
  type Card,
} from '@/features/cao';
import { bytesToHex, combineSeeds, hexToBytes, randomSeed, sha256Hex } from '@/utils/crypto';
import { genId } from '@/utils/id';
import type { Intention, ServerMessage } from '@/network/protocol/messages';
import {
  DEFAULT_CONFIG,
  MIN_PLAYERS,
  SPECTATOR_CAP,
  type PlayerView,
  type RevealedHand,
  type RoomConfig,
  type RoomState,
  type RoundModifier,
  type RoundResult,
} from './types';

const MAX_BOTS = 3;
const BOT_NAMES = ['Hứa Văn Cường', 'Đinh Lực', 'Phùng Trình Trình', 'Cao Tiến', 'Trần Đao Tử', 'Long Ngũ'] as const;
const CAO_CAI_MODIFIERS: readonly RoundModifier[] = ['DOUBLE_CAO', 'DOUBLE_BA_TIEN', 'TURBO_BET', 'BLIND_BETS'];
const CAO_RUA_MODIFIERS: readonly RoundModifier[] = ['TURBO_BET', 'SPEED_DEAL'];
const SPEED_DEAL_TIMEOUT_MS = 20_000;

const CHAT_CAP = 50;
// Auto-reveal safety timeout during DEALING so a disconnected/AFK player can
// never stall the table forever while still giving plenty of time to peel cards.
export const DEALING_TIMEOUT_MS = 45_000;
// The authoritative `state.history` rides inside the persisted RoomState that is
// rewritten and broadcast over WebSocket. Each RoundView is heavy (every player's
// revealed cards, seeds, deal order, results), so a deep cap bloats the hot path.
// Clients persist the FULL history in IndexedDB and merge it with this live
// snapshot (see HistoryPanel), so the server only needs enough for round numbering
// + a few recent replays.
const HISTORY_CAP = 8;

export interface AuthorityCallbacks {
  /** Push the latest authoritative state to every connection (incl. host loopback). */
  broadcast: (state: RoomState) => void;
  /** Send a targeted message to one player (errors, welcome). */
  sendTo: (playerId: string, msg: ServerMessage) => void;
}

/**
 * The authority's private (never-broadcast) state. Kept out of RoomState because
 * `pendingSeed` during BETTING would let a con compute the deck early. Persisted
 * alongside the room snapshot in Durable Object storage.
 */
export interface AuthoritySecrets {
  pendingSeedHex: string | null;
  pendingPlayerSeeds: Record<string, string>;
  /** Private dealt hands held during DEALING (never broadcast whole until REVEAL). */
  dealtHands?: Record<string, RevealedHand>;
  /** Players who permanently left mid-DEALING so settlement still preserves their name & balance. */
  departed?: Record<string, { name: string; balance: number }>;
  roundCounter: number;
}

export interface AuthorityOptions {
  roomId: string;
  hostId: string;
  hostName: string;
  config?: Partial<RoomConfig>;
  callbacks: AuthorityCallbacks;
  /**
   * Hydrate from persisted state instead of building a fresh room.
   * When given, `roomId`/`hostName`/`config` are ignored (already in the state).
   */
  snapshot?: RoomState;
  /** Persisted private state to resume with (paired with `snapshot`). */
  secrets?: AuthoritySecrets;
  /**
   * The Durable Object server runs alarms at `round.endsAt`, so the in-process
   * `setTimeout` is disabled there. Default: true.
   */
  useTimers?: boolean;
}

/**
 * Host-authoritative game loop. Holds the single source of truth, validates
 * every intention, and runs the LOBBY → BETTING → REVEAL state machine. The
 * deck/seed and unrevealed hands live only here and are never broadcast.
 *
 * Invariant: this code must never grant the host/cái any advantage — the cái's
 * hand is dealt from the same shuffled deck and its bets/accounting use the same
 * paths as any con.
 */
export class GameAuthority {
  private state: RoomState;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private roundCounter = 0;
  private readonly cb: AuthorityCallbacks;

  // Provably-fair: host seed is committed (hashed) before betting and kept
  // private until REVEAL; con entropy seeds are collected privately during
  // betting so the cái can't compute the deck early.
  private pendingSeed: Uint8Array | null = null;
  private pendingPlayerSeeds: Record<string, string> = {};
  private dealtHands: Record<string, RevealedHand> = {};
  private departed: Record<string, { name: string; balance: number }> = {};
  private starting = false;
  private readonly useTimers: boolean;

  constructor(opts: AuthorityOptions) {
    this.cb = opts.callbacks;
    this.useTimers = opts.useTimers ?? true;

    // Resume a persisted room instead of creating a fresh one.
    if (opts.snapshot) {
      this.state = opts.snapshot;
      const s = opts.secrets;
      this.roundCounter = s?.roundCounter ?? this.deriveRoundCounter(opts.snapshot);
      this.pendingSeed = s?.pendingSeedHex ? hexToBytes(s.pendingSeedHex) : null;
      this.pendingPlayerSeeds = s?.pendingPlayerSeeds ? { ...s.pendingPlayerSeeds } : {};
      this.dealtHands = s?.dealtHands ? { ...s.dealtHands } : {};
      this.departed = s?.departed
        ? Object.fromEntries(Object.entries(s.departed).map(([k, v]) => [k, { ...v }]))
        : {};
      return;
    }

    const config: RoomConfig = { ...DEFAULT_CONFIG, ...opts.config };
    this.state = {
      id: opts.roomId,
      hostId: opts.hostId,
      caiId: opts.hostId,
      status: 'LOBBY',
      config,
      players: [
        {
          id: opts.hostId,
          name: opts.hostName.trim().slice(0, 20) || 'Cái',
          balance: config.startingBalance,
          ready: true,
          isCai: true,
          connected: true,
        },
      ],
      spectators: [],
      round: null,
      history: [],
      chat: [],
      version: 1,
    };
  }

  getState(): RoomState {
    return this.state;
  }

  /**
   * Player-scoped view of RoomState: during DEALING, attaches ONLY `playerId`'s
   * own 3 dealt cards (`round.myCards`) so they can drag-peel smoothly locally,
   * while opponents' unflipped cards stay strictly hidden on the server.
   */
  getStateFor(playerId?: string): RoomState {
    const round = this.state.round;
    if (!round) return this.state;

    // Server-side masking for BLIND_BETS during BETTING: opponents cannot inspect stakes via WS frames.
    if (this.state.status === 'BETTING' && round.modifier === 'BLIND_BETS') {
      const betPlacedIds = Object.entries(round.bets)
        .filter(([, amt]) => amt > 0)
        .map(([id]) => id);
      const myStake = playerId && round.bets[playerId] ? { [playerId]: round.bets[playerId]! } : {};
      return {
        ...this.state,
        round: {
          ...round,
          bets: myStake,
          betPlacedIds,
        },
      };
    }

    if (this.state.status !== 'DEALING' || !playerId) return this.state;
    const mine = this.dealtHands[playerId];
    if (!mine) return this.state;
    return {
      ...this.state,
      round: {
        ...round,
        myCards: mine.cards,
      },
    };
  }

  /** True when at least one non-bot seat remains in the room. */
  hasHumanPlayers(): boolean {
    return this.state.players.some((p) => !p.isBot);
  }

  /** Internal helper used by RoomDO on room creation when `initialBots` is requested. */
  addBotInternal(): boolean {
    const botCount = this.state.players.filter((p) => p.isBot).length;
    if (botCount >= MAX_BOTS || this.state.players.length >= this.state.config.maxPlayers) return false;
    const used = new Set(this.state.players.map((p) => p.name));
    const baseName = BOT_NAMES.find((n) => !used.has(n)) ?? `Bot ${botCount + 1}`;
    const id = `bot:${genId().slice(0, 6)}`;
    this.state.players.push({
      id,
      name: this.uniqueName(baseName),
      balance: this.state.config.startingBalance,
      ready: true,
      isCai: false,
      connected: true,
      isBot: true,
    });
    return true;
  }

  /** Private state to persist alongside the snapshot. */
  getSecrets(): AuthoritySecrets {
    return {
      pendingSeedHex: this.pendingSeed ? bytesToHex(this.pendingSeed) : null,
      pendingPlayerSeeds: { ...this.pendingPlayerSeeds },
      dealtHands: Object.keys(this.dealtHands).length > 0 ? { ...this.dealtHands } : undefined,
      departed:
        Object.keys(this.departed).length > 0
          ? Object.fromEntries(Object.entries(this.departed).map(([k, v]) => [k, { ...v }]))
          : undefined,
      roundCounter: this.roundCounter,
    };
  }

  /**
   * Snapshots of players who permanently left during the current/last DEALING
   * round (with post-settle balance once settled) so durable accounting in D1
   * never resets their balance to 0.
   */
  getDeparted(): Readonly<Record<string, { name: string; balance: number }>> {
    return this.departed;
  }

  /**
   * Override a seat's chip balance from the player's durable profile (called
   * by the server right after JOIN/create so chips follow the player between
   * rooms). Pass `broadcast = false` during room creation to avoid emitting a
   * duplicate STATE before the host's WELCOME frame.
   */
  setBalance(playerId: string, balance: number, broadcast = true): void {
    const p = this.findPlayer(playerId);
    if (p) {
      p.balance = balance;
      if (broadcast) this.commit();
    }
  }

  /** Fallback when resuming without persisted secrets (e.g. legacy rows). */
  private deriveRoundCounter(state: RoomState): number {
    const fromHistory = state.history[0]?.roundNumber ?? 0;
    return Math.max(state.round?.roundNumber ?? 0, fromHistory);
  }

  dispose(): void {
    this.clearTimer();
  }

  /**
   * Alarm entry: close betting or force-reveal cards if the deadline has passed.
   * Returns true if it acted (so the caller knows to persist).
   */
  tickDeadline(now: number): boolean {
    const { status, round } = this.state;
    if (status === 'BETTING' && round?.endsAt != null && now >= round.endsAt) {
      this.closeBetting();
      return true;
    }
    if (status === 'DEALING' && round?.endsAt != null && now >= round.endsAt) {
      this.forceRevealAll();
      return true;
    }
    return false;
  }

  // ── connection lifecycle ──────────────────────────────────────────────

  /** A connection opened or reconnected; create/restore a player or spectator. */
  join(playerId: string, name: string, spectator = false): void {
    const existing = this.findPlayer(playerId);
    if (existing) {
      existing.connected = true;
      this.commit();
      return;
    }
    if (this.state.spectators.some((s) => s.id === playerId)) {
      this.commit(); // already a spectator (reconnect)
      return;
    }

    const connectedCount = this.state.players.filter((p) => p.connected).length;
    const full = connectedCount >= this.state.config.maxPlayers;

    if (spectator || full) {
      if (this.state.spectators.length >= SPECTATOR_CAP) {
        this.cb.sendTo(playerId, { v: 1, type: 'ERROR', code: 'ROOM_FULL', reason: 'Phòng đã đầy (cả chỗ xem)' });
        return;
      }
      this.state.spectators.push({ id: playerId, name: this.uniqueName(name) });
      if (full && !spectator) {
        this.cb.sendTo(playerId, { v: 1, type: 'ERROR', code: 'ROOM_FULL', reason: 'Phòng đã đầy — bạn vào xem' });
      }
      this.commit();
      return;
    }

    delete this.departed[playerId];
    this.state.players.push({
      id: playerId,
      name: this.uniqueName(name),
      balance: this.state.config.startingBalance,
      ready: false,
      isCai: false,
      connected: true,
    });
    this.commit();
  }

  /**
   * Permanent leave (the in-app "Rời phòng", vs. disconnect() which keeps the
   * seat for a reload-reconnect): free the seat entirely. If the leaver was the
   * cái, the next connected player inherits host + cái so the room stays open
   * until the last person walks out (host migration). The server deletes the
   * room when `players` empties.
   */
  leave(playerId: string): void {
    const p = this.findPlayer(playerId);
    if (!p) {
      if (this.state.spectators.some((s) => s.id === playerId)) {
        this.state.spectators = this.state.spectators.filter((s) => s.id !== playerId);
        this.commit();
      }
      return;
    }
    if (p.isCai) {
      this.state.players = this.state.players.filter((q) => q.id !== playerId);
      this.promoteNewCai();
      this.commit();
      return;
    }
    // Drop any live stake they left behind during BETTING (chips only move at settlement).
    if (this.state.status === 'BETTING' && this.state.round?.bets) {
      delete this.state.round.bets[playerId];
    }
    // If a con leaves mid-DEALING after locking their bet, snapshot their name
    // and balance and auto-flip their remaining cards so settlement still applies
    // their delta and durable accounting (D1) never overwrites their balance with 0.
    if (this.state.status === 'DEALING' && this.state.round?.flipped?.[playerId]) {
      this.departed[playerId] = { name: p.name, balance: p.balance };
      this.revealPlayerCards(playerId);
      if (this.allFlipped()) {
        this.settleRound(true);
      }
    }
    this.state.players = this.state.players.filter((q) => q.id !== playerId);
    this.commit();
  }

  /** The cái left for good — hand the room to the next human player (never a bot). */
  private promoteNewCai(): void {
    const heir =
      this.state.players.find((q) => !q.isBot && q.connected) ??
      this.state.players.find((q) => !q.isBot);
    if (!heir) return; // no human left — the server deletes the room
    this.state.caiId = heir.id;
    this.state.hostId = heir.id; // host == cái: the room is theirs now
    heir.isCai = true;
    heir.ready = true; // the cái is always in (same as a fresh room's host)
    // A round mid-BETTING or mid-DEALING was anchored on the old cái — abort it
    // and regroup in the lobby (chips only move at settlement, so nothing is lost).
    if (this.state.status === 'BETTING' || this.state.status === 'DEALING') {
      this.clearTimer();
      this.pendingSeed = null;
      this.pendingPlayerSeeds = {};
      this.dealtHands = {};
      this.departed = {};
      this.state.status = 'LOBBY';
      this.state.round = null;
    }
    this.addChat('system', 'Hệ thống', `👑 ${heir.name} là cái mới`);
  }

  /** A connection dropped; keep player seats, drop spectators. */
  disconnect(playerId: string): void {
    const p = this.findPlayer(playerId);
    if (p) {
      p.connected = false;
      if (p.id !== this.state.caiId) p.ready = false;
      this.commit();
      return;
    }
    if (this.state.spectators.some((s) => s.id === playerId)) {
      this.state.spectators = this.state.spectators.filter((s) => s.id !== playerId);
      this.commit();
    }
  }

  // ── intention handling ────────────────────────────────────────────────

  /**
   * Apply one intention. Async because START_ROUND/NEXT_ROUND await the deck
   * commitment (SHA-256). The Durable Object awaits it so it persists the
   * post-`beginRound` state, not the state before.
   */
  async submit(playerId: string, msg: Intention): Promise<void> {
    const p = this.findPlayer(playerId);
    switch (msg.type) {
      case 'JOIN':
        this.join(playerId, msg.name, msg.spectator);
        return;
      case 'REQUEST_SNAPSHOT':
        this.cb.sendTo(playerId, { v: 1, type: 'SNAPSHOT', state: this.getStateFor(playerId) });
        return;
      // Spectators (not seated players) may still chat. Reactions are ephemeral
      // and relayed directly by RoomDO, so they never reach the authority.
      case 'CHAT': {
        const name = p?.name ?? this.findSpectatorName(playerId);
        if (name) this.addChat(playerId, name, msg.text);
        return;
      }
      // A spectator takes a free seat — only between rounds, never mid-betting.
      case 'BECOME_PLAYER':
        this.becomePlayer(playerId);
        return;
    }
    if (!p) return; // remaining intentions require a seated player

    switch (msg.type) {
      case 'BECOME_SPECTATOR':
        this.becomeSpectator(p);
        return;
      case 'SET_READY':
        if (this.state.status === 'LOBBY' && !p.isCai) {
          p.ready = msg.ready;
          this.commit();
        }
        return;
      case 'PLACE_BET':
        this.placeBet(p, msg.amount);
        return;
      case 'CLEAR_BET':
        if (this.state.status === 'BETTING' && this.state.round && this.state.config.mode === 'CAO_CAI') {
          delete this.state.round.bets[p.id];
          this.commit();
        }
        return;
      case 'PLAYER_SEED':
        // Cons contribute entropy during betting. The cái must NOT (it knows the
        // host seed and could otherwise grind the combined seed).
        if (this.state.status === 'BETTING' && !p.isCai) this.pendingPlayerSeeds[p.id] = msg.seed;
        return;
      case 'UPDATE_CONFIG':
        // LOBBY or REVEAL — never mid-BETTING/DEALING (a live round's stakes are locked).
        if (p.isCai && this.state.status !== 'BETTING' && this.state.status !== 'DEALING') {
          this.applyConfig(msg.config);
        }
        return;
      case 'START_ROUND':
        if (p.isCai && this.state.status === 'LOBBY') await this.beginRound(playerId);
        return;
      case 'CLOSE_BETTING':
        if (p.isCai && this.state.status === 'BETTING') this.closeBetting();
        return;
      case 'FLIP_CARD':
        this.flipCard(playerId, msg.index);
        return;
      case 'FLIP_ALL':
        this.flipAll(playerId);
        return;
      case 'NEXT_ROUND':
        if (p.isCai && this.state.status === 'REVEAL') await this.beginRound(playerId);
        return;
      case 'BACK_TO_LOBBY':
        if (p.isCai && this.state.status !== 'LOBBY') this.toLobby();
        return;
      case 'ADD_BOT':
        this.addBot(p);
        return;
      case 'REMOVE_BOT':
        this.removeBot(p, msg.botId);
        return;
      case 'KICK_PLAYER':
        this.kickPlayer(p, msg.targetId);
        return;
      case 'TRANSFER_CAI':
        this.transferCai(p, msg.targetId);
        return;
      case 'SYNC_WALLET':
        // Handled at the RoomDO boundary (requires D1 read); no-op inside pure authority.
        return;
    }
  }

  private addBot(actor: PlayerView): void {
    if (!actor.isCai) return this.reject(actor.id, 'NOT_ALLOWED', 'Chỉ chủ phòng mới thêm được Bot');
    if (this.state.status !== 'LOBBY') return this.reject(actor.id, 'BAD_STATE', 'Chỉ thêm Bot khi đang ở sảnh');
    if (!this.addBotInternal()) {
      return this.reject(actor.id, 'ROOM_FULL', `Tối đa ${MAX_BOTS} Bot hoặc bàn đã đầy`);
    }
    this.commit();
  }

  private removeBot(actor: PlayerView, botId?: string): void {
    if (!actor.isCai) return this.reject(actor.id, 'NOT_ALLOWED', 'Chỉ chủ phòng mới bỏ được Bot');
    if (this.state.status !== 'LOBBY') return this.reject(actor.id, 'BAD_STATE', 'Chỉ bỏ Bot khi đang ở sảnh');
    const target = botId
      ? this.state.players.find((q) => q.isBot && q.id === botId)
      : [...this.state.players].reverse().find((q) => q.isBot);
    if (!target) return;
    this.state.players = this.state.players.filter((q) => q.id !== target.id);
    this.commit();
  }

  private kickPlayer(actor: PlayerView, targetId: string): void {
    if (!actor.isCai) return this.reject(actor.id, 'NOT_ALLOWED', 'Chỉ chủ phòng mới mời người khác ra được');
    if (this.state.status !== 'LOBBY') return this.reject(actor.id, 'BAD_STATE', 'Chỉ kick người khi đang ở sảnh');
    if (targetId === actor.id) return this.reject(actor.id, 'NOT_ALLOWED', 'Không thể tự kick chính mình');

    const seat = this.findPlayer(targetId);
    const spec = !seat ? this.state.spectators.find((s) => s.id === targetId) : undefined;
    if (!seat && !spec) return;

    const targetName = seat?.name ?? spec!.name;
    if (seat) {
      this.state.players = this.state.players.filter((q) => q.id !== targetId);
    } else {
      this.state.spectators = this.state.spectators.filter((s) => s.id !== targetId);
    }
    this.cb.sendTo(targetId, { v: 1, type: 'CLOSED', reason: 'Bạn đã bị chủ phòng mời khỏi bàn' });
    this.addChat('system', 'Hệ thống', `🚪 ${targetName} đã bị mời khỏi bàn`);
  }

  private transferCai(actor: PlayerView, targetId: string): void {
    if (!actor.isCai) return this.reject(actor.id, 'NOT_ALLOWED', 'Chỉ Cái hiện tại mới nhường Cái được');
    if (this.state.status !== 'LOBBY') return this.reject(actor.id, 'BAD_STATE', 'Chỉ nhường Cái khi đang ở sảnh');
    if (targetId === actor.id) return;

    const target = this.findPlayer(targetId);
    if (!target || !target.connected || target.isBot) {
      return this.reject(actor.id, 'NOT_ALLOWED', 'Chỉ có thể nhường Cái cho người chơi thật đang trực tuyến');
    }
    actor.isCai = false;
    actor.ready = true;
    target.isCai = true;
    target.ready = true;
    this.state.caiId = target.id;
    this.state.hostId = target.id;
    this.addChat('system', 'Hệ thống', `👑 ${target.name} là Cái mới`);
  }

  private refillBots(): void {
    const { minBet, startingBalance } = this.state.config;
    const floor = minBet * 5;
    const refill = Math.max(startingBalance, minBet * 10);
    for (const p of this.state.players) {
      if (p.isBot && p.balance < floor) {
        p.balance = refill;
      }
    }
  }

  // ── betting ───────────────────────────────────────────────────────────

  private placeBet(p: PlayerView, amount: number): void {
    const { status, round, config } = this.state;
    if (status !== 'BETTING' || !round) return this.reject(p.id, 'BAD_STATE', 'Không trong lượt cược');
    if (config.mode !== 'CAO_CAI') return this.reject(p.id, 'NOT_ALLOWED', 'Chế độ này cược cố định');
    if (p.isCai) return this.reject(p.id, 'NOT_ALLOWED', 'Cái không đặt cược');
    if (!p.connected || !p.ready) return this.reject(p.id, 'NOT_ALLOWED', 'Bạn chưa sẵn sàng');
    if (amount < config.minBet || amount > config.maxBet) {
      return this.reject(p.id, 'BET_REJECTED', `Cược phải từ ${config.minBet} đến ${config.maxBet}`);
    }
    if (amount > p.balance) return this.reject(p.id, 'BET_REJECTED', 'Không đủ chip');
    round.bets[p.id] = amount;
    this.commit();
  }

  // ── round lifecycle ───────────────────────────────────────────────────

  private async beginRound(hostId: string): Promise<void> {
    if (this.starting) return;
    const { config } = this.state;
    this.refillBots();
    const readyParticipants = this.state.players.filter((p) => p.connected && (p.ready || p.isCai));
    if (config.mode === 'CAO_CAI') {
      const readyCons = readyParticipants.filter((p) => !p.isCai);
      if (readyCons.length < 1) return this.reject(hostId, 'BAD_STATE', 'Cần ít nhất 1 người chơi sẵn sàng');
    } else {
      const cai = this.findPlayer(this.state.caiId);
      if (!cai || cai.balance < config.minBet) {
        return this.reject(
          hostId,
          'BET_REJECTED',
          `Chủ phòng không đủ chip cho mức cược ${config.minBet} — hãy giảm mức cược`,
        );
      }
      if (readyParticipants.length < MIN_PLAYERS) {
        return this.reject(hostId, 'BAD_STATE', `Cần ít nhất ${MIN_PLAYERS} người chơi`);
      }
      const affordable = readyParticipants.filter((p) => p.balance >= config.minBet);
      if (affordable.length < MIN_PLAYERS) {
        return this.reject(
          hostId,
          'BET_REJECTED',
          `Cần ít nhất ${MIN_PLAYERS} người đủ ${config.minBet} chip để mở ván — hãy giảm mức cược`,
        );
      }
    }

    this.starting = true;
    try {
      // Commit to the deck before betting opens: publish only SHA-256(hostSeed).
      this.pendingSeed = randomSeed(32);
      this.pendingPlayerSeeds = {};
      this.departed = {};
      const deckCommitment = await sha256Hex(this.pendingSeed);
      if (this.state.status === 'BETTING') return; // a round already started during the await

      // Pick an optional party-mode modifier using CSPRNG (separate from pendingSeed
      // so provably-fair deck verification stays 100% unchanged).
      let modifier: RoundModifier = 'NONE';
      if (config.partyMode) {
        const pool = config.mode === 'CAO_RUA' ? CAO_RUA_MODIFIERS : CAO_CAI_MODIFIERS;
        const pick = randomSeed(1)[0]! % pool.length;
        modifier = pool[pick]!;
      }
      const betSeconds = modifier === 'TURBO_BET' ? Math.min(config.bettingSeconds, 8) : config.bettingSeconds;

      this.roundCounter += 1;
      const bets: Record<string, number> = {};
      if (config.mode === 'CAO_RUA') {
        // Equal-ante pot: every ready participant who can afford the ante is in.
        for (const p of readyParticipants) {
          if (p.balance >= config.minBet) bets[p.id] = config.minBet;
        }
      }
      this.state.round = {
        roundNumber: this.roundCounter,
        bets,
        endsAt: Date.now() + betSeconds * 1000,
        deckCommitment,
        ...(modifier !== 'NONE' ? { modifier } : {}),
      };
      this.state.status = 'BETTING';
      this.clearTimer();
      // Server (Durable Object) drives deadlines via alarms at `round.endsAt`,
      // so no in-process timer is scheduled when `useTimers` is false.
      if (this.useTimers) {
        this.timer = setTimeout(() => this.closeBetting(), betSeconds * 1000);
      }
      this.commit();
    } finally {
      this.starting = false;
    }
  }

  /**
   * Close betting and deal face-down cards (BETTING → DEALING).
   * Cards stay hidden on the server until each player flips their own cards via
   * FLIP_CARD / FLIP_ALL; only once EVERY participant has flipped all 3 cards
   * (or the dealing deadline expires) does `settleRound()` run.
   */
  private closeBetting(): void {
    this.clearTimer();
    const { round } = this.state;
    if (!round || this.state.status !== 'BETTING') return;

    const participants = this.resolveParticipants();
    if (participants.length < MIN_PLAYERS) {
      // Not enough stakes to play — keep the betting window open (don't drop to
      // lobby), pause the countdown, and notify the cái so they can wait/retry.
      round.endsAt = null;
      this.reject(this.state.caiId, 'BAD_STATE', 'Chưa có ai đặt cược — chưa thể chốt');
      this.commit();
      return;
    }
    if (!deckCanSeat(participants.length)) {
      round.endsAt = null;
      this.reject(this.state.caiId, 'BAD_STATE', 'Quá nhiều người chơi cho một bộ bài');
      this.commit();
      return;
    }

    // Final shuffle seed = committed host seed mixed with all con entropy seeds.
    const finalSeed = combineSeeds(this.pendingSeed ?? randomSeed(), Object.values(this.pendingPlayerSeeds));
    const deck = shuffle(createDeck(), finalSeed);
    const ids = participants.map((p) => p.id);
    const { hands } = dealFromDeck(deck, ids);

    const dealt: Record<string, RevealedHand> = {};
    const flipped: Record<string, [boolean, boolean, boolean]> = {};
    const revealedCards: Record<string, [Card | null, Card | null, Card | null]> = {};
    for (const { playerId, hand } of hands) {
      dealt[playerId] = { cards: hand.cards, score: hand.score, baTien: hand.baTien };
      flipped[playerId] = [false, false, false];
      revealedCards[playerId] = [null, null, null];
    }

    const dealTimeout = round.modifier === 'SPEED_DEAL' ? SPEED_DEAL_TIMEOUT_MS : DEALING_TIMEOUT_MS;
    this.dealtHands = dealt;
    round.dealOrder = ids;
    round.flipped = flipped;
    round.revealedCards = revealedCards;
    round.endsAt = Date.now() + dealTimeout;
    this.state.status = 'DEALING';

    if (this.useTimers) {
      this.timer = setTimeout(() => this.forceRevealAll(), dealTimeout);
    }
    this.commit();
  }

  /** Flip one specific card (0 | 1 | 2) for a participant during DEALING. */
  private flipCard(playerId: string, index: 0 | 1 | 2): void {
    const { round } = this.state;
    if (this.state.status !== 'DEALING' || !round?.flipped || !round.revealedCards) return;
    const mask = round.flipped[playerId];
    const pub = round.revealedCards[playerId];
    const secret = this.dealtHands[playerId];
    if (!mask || !pub || !secret) return;
    if (mask[index]) return; // already flipped — idempotent no-op

    mask[index] = true;
    pub[index] = secret.cards[index] ?? null;

    if (this.allFlipped()) {
      this.settleRound();
    } else {
      this.commit();
    }
  }

  /** Flip all 3 remaining cards for a participant during DEALING. */
  private flipAll(playerId: string): void {
    const { round } = this.state;
    if (this.state.status !== 'DEALING' || !round?.flipped) return;
    if (!round.flipped[playerId] || !this.dealtHands[playerId]) return;

    const changed = this.revealPlayerCards(playerId);
    if (!changed) return;

    if (this.allFlipped()) {
      this.settleRound();
    } else {
      this.commit();
    }
  }

  /** Reveal all remaining unflipped cards for every participant (dealing timeout). */
  private forceRevealAll(): void {
    if (this.state.status !== 'DEALING' || !this.state.round?.flipped) return;
    for (const pid of Object.keys(this.state.round.flipped)) {
      this.revealPlayerCards(pid);
    }
    this.settleRound();
  }

  private revealPlayerCards(playerId: string): boolean {
    const { round } = this.state;
    const mask = round?.flipped?.[playerId];
    const pub = round?.revealedCards?.[playerId];
    const secret = this.dealtHands[playerId];
    if (!mask || !pub || !secret) return false;
    let changed = false;
    for (let i = 0; i < 3; i++) {
      if (!mask[i]) {
        mask[i] = true;
        pub[i] = secret.cards[i] ?? null;
        changed = true;
      }
    }
    return changed;
  }

  private allFlipped(): boolean {
    const flipped = this.state.round?.flipped;
    if (!flipped) return false;
    const entries = Object.values(flipped);
    return entries.length > 0 && entries.every((m) => m[0] && m[1] && m[2]);
  }

  /** Finalize & settle the round once every participant has flipped all 3 cards (DEALING → REVEAL). */
  private settleRound(deferCommit = false): void {
    this.clearTimer();
    const { round, config } = this.state;
    if (!round || this.state.status !== 'DEALING') return;

    const ids = round.dealOrder ?? Object.keys(this.dealtHands);
    const evaluated = new Map(ids.map((id) => [id, evaluateHand(this.dealtHands[id]!.cards)]));

    let result: RoundResult;
    if (config.mode === 'CAO_CAI') {
      const caiHand = evaluated.get(this.state.caiId)!;
      const cons: CaoCaiCon[] = ids
        .filter((id) => id !== this.state.caiId)
        .map((id) => ({ playerId: id, hand: evaluated.get(id)!, bet: round.bets[id] ?? 0 }))
        .filter((c) => c.bet > 0);
      const effCaoPayout = round.modifier === 'DOUBLE_CAO' ? Math.max(config.caoPayout, 2) : config.caoPayout;
      const effBaTienPayout = round.modifier === 'DOUBLE_BA_TIEN' ? Math.max(config.baTienPayout, 2) : config.baTienPayout;
      const s = settleCaoCai(this.state.caiId, caiHand, cons, {
        baTienPayout: effBaTienPayout,
        caoPayout: effCaoPayout,
      });
      result = { mode: 'CAO_CAI', deltas: s.deltas, outcomes: s.outcomes, roundNumber: round.roundNumber };
    } else {
      const s = settlePot(
        config.minBet,
        ids.map((id) => ({ playerId: id, hand: evaluated.get(id)! })),
      );
      result = { mode: 'CAO_RUA', deltas: s.deltas, potWinner: s.potWinner, roundNumber: round.roundNumber };
    }

    for (const [pid, delta] of Object.entries(result.deltas)) {
      const player = this.findPlayer(pid);
      if (player) {
        player.balance += delta;
        if (this.departed[pid]) {
          this.departed[pid] = { name: player.name, balance: player.balance };
        }
      } else if (this.departed[pid]) {
        this.departed[pid].balance += delta;
      }
    }

    round.hands = { ...this.dealtHands };
    round.result = result;
    round.endsAt = null;
    round.myCards = undefined;
    // Reveal the provably-fair data now that every hand is open.
    round.playerSeeds = { ...this.pendingPlayerSeeds };
    if (this.pendingSeed) round.hostSeedRevealed = bytesToHex(this.pendingSeed);

    this.pendingSeed = null;
    this.pendingPlayerSeeds = {};
    this.dealtHands = {};
    this.state.status = 'REVEAL';
    // Keep the full round view (cards + fairness data) so it can be replayed/verified.
    this.state.history = [{ ...round }, ...this.state.history].slice(0, HISTORY_CAP);
    if (!deferCommit) this.commit();
  }

  private resolveParticipants(): PlayerView[] {
    const { round, config } = this.state;
    if (!round) return [];
    if (config.mode === 'CAO_CAI') {
      const cai = this.findPlayer(this.state.caiId);
      const cons = this.state.players.filter(
        (p) => !p.isCai && p.connected && (round.bets[p.id] ?? 0) > 0,
      );
      return cai && cons.length > 0 ? [cai, ...cons] : [];
    }
    return this.state.players.filter((p) => (round.bets[p.id] ?? 0) > 0);
  }

  // ── seat ↔ spectator switching ────────────────────────────────────────
  // Allowed only between rounds (LOBBY/REVEAL): a mid-betting switch would
  // orphan a live stake or let someone dodge a settled loss.

  /** A seated con steps back to watch. The cái can never leave the seat. */
  private becomeSpectator(p: PlayerView): void {
    if (this.state.status === 'BETTING' || this.state.status === 'DEALING') {
      return this.reject(p.id, 'BAD_STATE', 'Đang trong ván chơi — chờ hết ván');
    }
    if (p.isCai) return this.reject(p.id, 'NOT_ALLOWED', 'Cái không thể chuyển sang xem');
    if (this.state.spectators.length >= SPECTATOR_CAP) {
      return this.reject(p.id, 'ROOM_FULL', 'Hết chỗ xem');
    }
    this.state.players = this.state.players.filter((q) => q.id !== p.id);
    this.state.spectators.push({ id: p.id, name: p.name });
    this.commit();
  }

  /**
   * A spectator takes a free seat (ready=false, so they opt into the next
   * round explicitly). The server overrides the balance from the durable
   * profile right after (same as JOIN).
   */
  private becomePlayer(playerId: string): void {
    const spec = this.state.spectators.find((s) => s.id === playerId);
    if (!spec) return;
    if (this.state.status === 'BETTING' || this.state.status === 'DEALING') {
      return this.reject(playerId, 'BAD_STATE', 'Đang trong ván chơi — chờ hết ván');
    }
    const connectedCount = this.state.players.filter((p) => p.connected).length;
    if (connectedCount >= this.state.config.maxPlayers) {
      return this.reject(playerId, 'ROOM_FULL', 'Bàn đã đủ người chơi');
    }
    this.state.spectators = this.state.spectators.filter((s) => s.id !== playerId);
    this.state.players.push({
      id: playerId,
      name: spec.name,
      balance: this.state.config.startingBalance,
      ready: false,
      isCai: false,
      connected: true,
    });
    this.commit();
  }

  /** The cái edits room settings (LOBBY/REVEAL). Validated by the protocol schema. */
  private applyConfig(patch: Partial<RoomConfig>): void {
    const next: RoomConfig = { ...this.state.config, ...patch };
    if (next.mode === 'CAO_RUA') {
      const cai = this.findPlayer(this.state.caiId);
      if (cai && next.minBet > cai.balance) {
        return this.reject(
          this.state.caiId,
          'BET_REJECTED',
          `Mức cược (${next.minBet}) vượt quá số dư chủ phòng (${cai.balance} chip)`,
        );
      }
    }
    if (next.minBet > next.maxBet) next.maxBet = next.minBet;
    // startingBalance / maxPlayers changes affect future joiners, not existing seats.
    this.state.config = next;
    this.commit();
  }

  private toLobby(): void {
    this.clearTimer();
    this.pendingSeed = null;
    this.pendingPlayerSeeds = {};
    this.dealtHands = {};
    this.departed = {};
    this.state.status = 'LOBBY';
    this.state.round = null;
    this.commit();
  }

  // ── chat ──────────────────────────────────────────────────────────────

  private addChat(playerId: string, name: string, text: string): void {
    this.state.chat = [
      ...this.state.chat,
      { id: genId(), playerId, name, text, ts: Date.now() },
    ].slice(-CHAT_CAP);
    this.commit();
  }

  private findSpectatorName(id: string): string | undefined {
    return this.state.spectators.find((s) => s.id === id)?.name;
  }

  // ── helpers ───────────────────────────────────────────────────────────

  private findPlayer(id: string): PlayerView | undefined {
    return this.state.players.find((p) => p.id === id);
  }

  private uniqueName(raw: string): string {
    const base = raw.trim().slice(0, 20) || 'Người chơi';
    const taken = new Set([
      ...this.state.players.map((p) => p.name),
      ...this.state.spectators.map((s) => s.name),
    ]);
    if (!taken.has(base)) return base;
    for (let i = 2; i < 100; i++) {
      const candidate = `${base} #${i}`;
      if (!taken.has(candidate)) return candidate;
    }
    return `${base} #${genId().slice(0, 4)}`;
  }

  private reject(playerId: string, code: 'ROOM_FULL' | 'NAME_TAKEN' | 'BET_REJECTED' | 'NOT_ALLOWED' | 'BAD_STATE', reason: string): void {
    this.cb.sendTo(playerId, { v: 1, type: 'ERROR', code, reason });
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private commit(): void {
    this.state.version += 1;
    this.cb.broadcast(this.state);
  }
}
