import { create } from 'zustand';
import type { CalloutMsg, ReactionMsg, RoomConfig, RoomState, TableSlamMsg } from '@/features/room/types';
import type { CalloutId, Intention } from '@/network/protocol/messages';
import { CloudflareSession } from '@/app/session/cloudflareSession';
import { ensureIdentity } from '@/network/cf/auth';
import { getToken } from '@/network/cf/apiClient';
import type { ConnStatus, Session, SessionHooks } from '@/app/session/types';
import { genRoomCode } from '@/utils/id';
import { clearSession, loadSession, saveSession, setStoredName } from '@/utils/storage';

/** Keep the floating-reaction overlay bounded; they fade after a few seconds. */
const REACTION_CAP = 24;

export interface CreateRoomOptions {
  config?: Partial<RoomConfig>;
  isPublic?: boolean;
  roomName?: string;
  initialBots?: number;
  pin?: string;
}

export interface PinChallenge {
  roomId: string;
  name: string;
  asSpectator: boolean;
  error: string | null;
}

interface AppState {
  room: RoomState | null;
  me: { playerId: string; name: string } | null;
  /**
   * Ephemeral table reactions (Realtime broadcast, not authoritative state).
   * Transient and client-local — never persisted, capped, cleared on leave.
   */
  reactions: ReactionMsg[];
  lastSlam: TableSlamMsg | null;
  callouts: Record<string, CalloutMsg>;
  lastBet: number | null;
  latencyMs: number | null;
  pinChallenge: PinChallenge | null;
  status: ConnStatus;
  /** Fatal connection error (room not found, closed, etc.). */
  fatal: string | null;
  /** Transient notice (bet rejected, etc.) shown then cleared by the UI. */
  notice: string | null;
  /**
   * In-flight command intentions, keyed by action (e.g. 'bet', 'ready'). The
   * server round trip is ~1s+, so the UI shows a pending/disabled state for the
   * duration instead of looking frozen. Set true on send, false on response.
   */
  pending: Record<string, boolean>;
  /**
   * My own bet shown optimistically for the ~1s the PLACE_BET/CLEAR_BET round
   * trip is in flight, so the chips that fly to my pot land on a real number
   * instead of empty felt. Display-only: the server stays authoritative — this
   * is reconciled away the instant the response state arrives (see `placeBet`).
   * `amount: 0` optimistically clears the pot. Scoped to a round so a stale
   * value from a prior round never leaks (guarded in `selectMyBet`).
   */
  optimisticBet: { round: number; amount: number } | null;
  /** Optimistic local flip mask during DEALING so card flips feel 0ms while syncing to server. */
  optimisticFlips: { round: number; mask: [boolean, boolean, boolean] } | null;

  createRoom: (name: string, opts?: CreateRoomOptions) => void;
  joinRoom: (code: string, name: string, asSpectator?: boolean, pin?: string) => void;
  submitPin: (pin: string) => void;
  /** Auto-rejoin a stored room after a page reload (clients only). */
  tryReconnect: () => boolean;
  leave: () => void;

  updateConfig: (config: Partial<RoomConfig>) => void;

  setReady: (ready: boolean) => void;
  /** Step back from my seat to watch-only (between rounds). */
  becomeSpectator: () => void;
  /** Take a free seat as a player again (between rounds). */
  becomePlayer: () => void;
  placeBet: (amount: number) => void;
  clearBet: () => void;
  startRound: () => void;
  closeBetting: () => void;
  flipCard: (index: 0 | 1 | 2) => void;
  flipAll: () => void;
  nextRound: () => void;
  backToLobby: () => void;
  addBot: () => void;
  removeBot: (botId?: string) => void;
  kickPlayer: (targetId: string) => void;
  transferCai: (targetId: string) => void;
  syncWallet: () => void;
  sendChat: (text: string) => void;
  sendSeed: (seed: string) => void;
  sendReaction: (emoji: string) => void;
  sendTableSlam: () => void;
  sendCallout: (id: CalloutId) => void;

  clearNotice: () => void;
  /** True if I am the cái/host of the current room. */
  isHost: () => boolean;
}

let session: Session | null = null;
let sessionSeq = 0;
let betSeq = 0;
let lastJoinParams: { roomId: string; name: string; asSpectator: boolean } | null = null;
const pendingCounts = new Map<string, number>();
const calloutTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearAllCalloutTimers(): void {
  for (const t of calloutTimers.values()) clearTimeout(t);
  calloutTimers.clear();
}

export const useGame = create<AppState>((set, get) => {
  const hooks = (name: string): SessionHooks => ({
    onState: (state) =>
      set((s) => ({
        room: state,
        optimisticFlips:
          state.status === 'DEALING' &&
          s.optimisticFlips &&
          s.optimisticFlips.round === state.round?.roundNumber
            ? s.optimisticFlips
            : null,
      })),
    onReaction: (reaction) =>
      set((s) => ({ reactions: [...s.reactions, reaction].slice(-REACTION_CAP) })),
    onTableSlam: (slam) => set({ lastSlam: slam }),
    onCallout: (callout) => {
      const prev = calloutTimers.get(callout.playerId);
      if (prev) clearTimeout(prev);
      set((s) => ({ callouts: { ...s.callouts, [callout.playerId]: callout } }));
      const t = setTimeout(() => {
        calloutTimers.delete(callout.playerId);
        set((s) => {
          if (s.callouts[callout.playerId]?.id !== callout.id) return s;
          const next = { ...s.callouts };
          delete next[callout.playerId];
          return { callouts: next };
        });
      }, 2800);
      calloutTimers.set(callout.playerId, t);
    },
    onLatency: (latencyMs) => set({ latencyMs }),
    onStatus: (status, detail) =>
      set((s) => ({
        status,
        latencyMs: status === 'connected' ? s.latencyMs : null,
        fatal: status === 'error' || status === 'closed' ? detail ?? s.fatal : null,
      })),
    onServerMessage: (msg) => {
      if (msg.type === 'WELCOME') {
        set({ me: { playerId: msg.playerId, name }, pinChallenge: null });
      } else if (msg.type === 'ERROR') {
        if (msg.code === 'PIN_REQUIRED' || msg.code === 'WRONG_PIN') {
          const pendingJoin = lastJoinParams;
          if (pendingJoin) {
            set({
              pinChallenge: {
                roomId: pendingJoin.roomId,
                name: pendingJoin.name,
                asSpectator: pendingJoin.asSpectator,
                error: msg.code === 'WRONG_PIN' ? msg.reason : null,
              },
              status: 'idle',
            });
          } else {
            set({ fatal: msg.reason });
          }
        } else {
          set({ notice: msg.reason });
        }
      } else if (msg.type === 'CLOSED') {
        clearSession();
        set({ fatal: msg.reason });
      }
    },
  });

  // A failed connection means the stored session is stale — don't loop on reload.
  const hooksWithSessionGuard = (name: string): SessionHooks => {
    const base = hooks(name);
    return {
      ...base,
      onStatus: (status, detail) => {
        if (status === 'error' || status === 'closed') clearSession();
        base.onStatus(status, detail);
      },
    };
  };

  // Fire-and-forget: high-frequency, no pending UI (chat, seeds).
  const dispatch = (intention: Intention) => void session?.send(intention);

  // A user command: ref-count `key` while in flight so rapid overlapping calls
  // don't flip pending back to false until the last one resolves.
  const command = async (key: string, intention: Intention) => {
    if (!session) return;
    const mySessionSeq = sessionSeq;
    const nextCount = (pendingCounts.get(key) ?? 0) + 1;
    pendingCounts.set(key, nextCount);
    if (nextCount === 1) set((s) => ({ pending: { ...s.pending, [key]: true } }));
    try {
      await session.send(intention);
    } finally {
      if (mySessionSeq === sessionSeq) {
        const remaining = Math.max(0, (pendingCounts.get(key) ?? 1) - 1);
        if (remaining === 0) {
          pendingCounts.delete(key);
          set((s) => ({ pending: { ...s.pending, [key]: false } }));
        } else {
          pendingCounts.set(key, remaining);
        }
      }
    }
  };

  return {
    room: null,
    me: null,
    reactions: [],
    lastSlam: null,
    callouts: {},
    lastBet: null,
    latencyMs: null,
    pinChallenge: null,
    status: 'idle',
    fatal: null,
    notice: null,
    pending: {},
    optimisticBet: null,
    optimisticFlips: null,

    createRoom: async (name, opts) => {
      const seq = ++sessionSeq;
      session?.leave();
      session = null;
      pendingCounts.clear();
      const roomId = genRoomCode();
      const isPublic = opts?.isPublic ?? true;
      const roomName = opts?.roomName?.trim() || undefined;
      const initialBots = opts?.initialBots;
      const pin = opts?.pin;
      lastJoinParams = null;
      clearAllCalloutTimers();
      setStoredName(name);
      set({ status: 'connecting', fatal: null, notice: null, room: null, reactions: [], lastSlam: null, callouts: {}, lastBet: null, latencyMs: null, pinChallenge: null, pending: {}, optimisticBet: null, optimisticFlips: null });
      // The id is the (anonymous) auth uid; resolving it is async.
      const playerId = await ensureIdentity();
      if (seq !== sessionSeq) return; // cancelled by leave() or a newer create/join
      set({ me: { playerId, name } });
      // Server-authoritative: room state is durable, so a host CAN rejoin after a
      // reload (handled in tryReconnect as a normal JOIN). `isPublic` controls
      // whether the room is listed in the discovery browser.
      saveSession({ roomId, name, isHost: true, spectator: false });
      session = new CloudflareSession(
        { roomId, playerId, name, role: 'host', config: opts?.config ?? {}, isPublic, roomName, initialBots, pin, token: getToken() ?? '' },
        hooksWithSessionGuard(name),
      );
    },

    joinRoom: async (code, name, asSpectator = false, pin) => {
      const seq = ++sessionSeq;
      session?.leave();
      session = null;
      pendingCounts.clear();
      const roomId = code.trim().toUpperCase();
      lastJoinParams = { roomId, name, asSpectator };
      clearAllCalloutTimers();
      setStoredName(name);
      saveSession({ roomId, name, isHost: false, spectator: asSpectator });
      set({ status: 'connecting', fatal: null, notice: null, room: null, reactions: [], lastSlam: null, callouts: {}, lastBet: null, latencyMs: null, pinChallenge: null, pending: {}, optimisticBet: null, optimisticFlips: null });
      const playerId = await ensureIdentity();
      if (seq !== sessionSeq) return; // cancelled by leave() or a newer create/join
      set({ me: { playerId, name } });
      session = new CloudflareSession(
        { roomId, playerId, name, role: 'client', spectator: asSpectator, pin, token: getToken() ?? '' },
        hooksWithSessionGuard(name),
      );
    },

    submitPin: (pin) => {
      const c = get().pinChallenge;
      if (!c) return;
      void get().joinRoom(c.roomId, c.name, c.asSpectator, pin.trim());
    },

    tryReconnect: () => {
      const stored = loadSession();
      if (!stored) return false;
      // State is durable on the server, so anyone (incl. the cái) rejoins via a
      // normal JOIN — the server matches their existing seat by playerId.
      void get().joinRoom(stored.roomId, stored.name, stored.spectator);
      return true;
    },

    leave: () => {
      sessionSeq += 1;
      betSeq += 1;
      lastJoinParams = null;
      clearAllCalloutTimers();
      pendingCounts.clear();
      session?.leave();
      session = null;
      clearSession();
      set({
        room: null,
        me: null,
        reactions: [],
        lastSlam: null,
        callouts: {},
        lastBet: null,
        latencyMs: null,
        pinChallenge: null,
        status: 'idle',
        fatal: null,
        notice: null,
        pending: {},
        optimisticBet: null,
        optimisticFlips: null,
      });
    },

    updateConfig: (config) => void command('config', { type: 'UPDATE_CONFIG', config }),

    setReady: (ready) => void command('ready', { type: 'SET_READY', ready }),
    // One shared pending key: the two directions are mutually exclusive.
    becomeSpectator: () => void command('seatswap', { type: 'BECOME_SPECTATOR' }),
    becomePlayer: () => void command('seatswap', { type: 'BECOME_PLAYER' }),
    // Optimistic: paint my stake at my seat immediately, then let the server's
    // response state win. After `await` the authoritative state is already
    // applied (via onState), so dropping the optimistic value never flickers —
    // an accepted bet matches it, a rejected one reverts to no pot + a notice.
    placeBet: async (amount) => {
      const seq = ++betSeq;
      const round = get().room?.round?.roundNumber;
      if (round != null) set({ optimisticBet: { round, amount }, lastBet: amount });
      else set({ lastBet: amount });
      await command('bet', { type: 'PLACE_BET', amount });
      if (seq === betSeq) set({ optimisticBet: null });
    },
    clearBet: async () => {
      const seq = ++betSeq;
      const round = get().room?.round?.roundNumber;
      if (round != null) set({ optimisticBet: { round, amount: 0 } });
      await command('bet', { type: 'CLEAR_BET' });
      if (seq === betSeq) set({ optimisticBet: null });
    },
    startRound: () => void command('start', { type: 'START_ROUND' }),
    closeBetting: () => void command('close', { type: 'CLOSE_BETTING' }),
    flipCard: (index) => {
      const st = get();
      const roundNum = st.room?.round?.roundNumber;
      if (st.room?.status === 'DEALING' && roundNum != null) {
        const cur = selectMyFlippedMask(st);
        const next: [boolean, boolean, boolean] = [cur[0], cur[1], cur[2]];
        next[index] = true;
        set({ optimisticFlips: { round: roundNum, mask: next } });
      }
      dispatch({ type: 'FLIP_CARD', index });
    },
    flipAll: () => {
      const st = get();
      const roundNum = st.room?.round?.roundNumber;
      if (st.room?.status === 'DEALING' && roundNum != null) {
        set({ optimisticFlips: { round: roundNum, mask: [true, true, true] } });
      }
      dispatch({ type: 'FLIP_ALL' });
    },
    nextRound: () => void command('next', { type: 'NEXT_ROUND' }),
    backToLobby: () => void command('lobby', { type: 'BACK_TO_LOBBY' }),
    addBot: () => void command('bot', { type: 'ADD_BOT' }),
    removeBot: (botId) => void command('bot', { type: 'REMOVE_BOT', botId }),
    kickPlayer: (targetId) => void command('mod', { type: 'KICK_PLAYER', targetId }),
    transferCai: (targetId) => void command('mod', { type: 'TRANSFER_CAI', targetId }),
    syncWallet: () => void command('wallet', { type: 'SYNC_WALLET' }),
    sendChat: (text) => dispatch({ type: 'CHAT', text }),
    sendSeed: (seed) => dispatch({ type: 'PLAYER_SEED', seed }),
    sendReaction: (emoji) => session?.sendReaction(emoji),
    sendTableSlam: () => session?.sendTableSlam(),
    sendCallout: (id) => session?.sendCallout(id),

    clearNotice: () => set({ notice: null }),
    isHost: () => {
      const { room, me } = get();
      return !!room && !!me && room.hostId === me.playerId;
    },
  };
});

/** Selector helper: my player record in the current room (if any). */
export function selectMe(state: AppState) {
  if (!state.room || !state.me) return undefined;
  return state.room.players.find((p) => p.id === state.me!.playerId);
}

/**
 * My current stake to render — the optimistic value while a bet round trip is
 * in flight (scoped to this round, BETTING only), otherwise the authoritative
 * `round.bets[me]`. Returns undefined for "no pot" (incl. an optimistic clear).
 */
export function selectMyBet(state: AppState): number | undefined {
  const me = selectMe(state);
  const round = state.room?.round;
  if (!me || !round) return undefined;
  const opt = state.optimisticBet;
  if (opt && state.room!.status === 'BETTING' && opt.round === round.roundNumber) {
    return opt.amount > 0 ? opt.amount : undefined;
  }
  return round.bets[me.id];
}

/** True if I'm watching as a spectator (not a seated player). */
export function selectIsSpectator(state: AppState): boolean {
  if (!state.room || !state.me) return false;
  return state.room.spectators.some((s) => s.id === state.me!.playerId);
}

/** Pre-allocated tuples so `selectMyFlippedMask` stays referentially stable for Zustand/useSyncExternalStore. */
const FLIP_TUPLES: readonly [boolean, boolean, boolean][] = [
  [false, false, false],
  [true, false, false],
  [false, true, false],
  [true, true, false],
  [false, false, true],
  [true, false, true],
  [false, true, true],
  [true, true, true],
];

/** My synced 3-card flip mask (merges authoritative `round.flipped` with optimistic flips). */
export function selectMyFlippedMask(state: AppState): [boolean, boolean, boolean] {
  const me = selectMe(state);
  const round = state.room?.round;
  if (!me || !round) return FLIP_TUPLES[0]!;
  if (state.room?.status === 'REVEAL') return FLIP_TUPLES[7]!;
  const auth = round.flipped?.[me.id];
  const opt =
    state.optimisticFlips && state.optimisticFlips.round === round.roundNumber
      ? state.optimisticFlips.mask
      : null;
  const b0 = Boolean(auth?.[0] || opt?.[0]);
  const b1 = Boolean(auth?.[1] || opt?.[1]);
  const b2 = Boolean(auth?.[2] || opt?.[2]);
  return FLIP_TUPLES[(b0 ? 1 : 0) | (b1 ? 2 : 0) | (b2 ? 4 : 0)]!;
}
