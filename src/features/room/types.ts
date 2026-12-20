import type { Card, GameMode } from '@/features/cao';

export type RoomStatus = 'LOBBY' | 'BETTING' | 'DEALING' | 'REVEAL';

export type RoundModifier = 'NONE' | 'DOUBLE_CAO' | 'DOUBLE_BA_TIEN' | 'TURBO_BET' | 'BLIND_BETS' | 'SPEED_DEAL';

export interface RoomConfig {
  maxPlayers: number; // 2–16 (deck supports ≤17)
  startingBalance: number;
  minBet: number;
  maxBet: number;
  bettingSeconds: number;
  mode: GameMode;
  baTienPayout: number; // multiplier, 1 = off
  caoPayout: number; // multiplier, 1 = off
  allowRebuy: boolean;
  /** Optional "Tiệc Thần Bài" party mode: server picks a fair random modifier each round. */
  partyMode?: boolean;
}

export const DEFAULT_CONFIG: RoomConfig = {
  maxPlayers: 16,
  startingBalance: 1000,
  minBet: 10,
  maxBet: 500,
  bettingSeconds: 15,
  mode: 'CAO_CAI',
  baTienPayout: 1,
  caoPayout: 1,
  allowRebuy: true,
  partyMode: false,
};

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 16;

export interface PlayerView {
  id: string;
  name: string;
  balance: number;
  ready: boolean;
  isCai: boolean;
  connected: boolean;
  /** Server-driven AI bot seat (never promoted to cái, excluded from D1 stats). */
  isBot?: boolean;
}

export interface RevealedHand {
  cards: Card[];
  score: number;
  baTien: boolean;
}

export interface RoundResult {
  mode: GameMode;
  /** Net chip change per player this round. */
  deltas: Record<string, number>;
  /** Cào cái: each con's result vs the cái. */
  outcomes?: Record<string, 'WIN' | 'LOSE'>;
  /** Cào rùa: the single pot winner. */
  potWinner?: string;
  roundNumber: number;
}

export interface RoundView {
  roundNumber: number;
  /** playerId → stake (Cào cái: cons only; Cào rùa: every participant's ante). */
  bets: Record<string, number>;
  /** Betting or card-flip deadline in server-clock ms; null when no timer is active. */
  endsAt: number | null;
  /** Present only at REVEAL — hidden during betting/dealing so no one can peek others' unflipped cards. */
  hands?: Record<string, RevealedHand>;
  /**
   * Synced per-card flip state during DEALING (and all-true at REVEAL):
   * `flipped[playerId][0..2]` tells every device which cards each player has turned face-up.
   */
  flipped?: Record<string, [boolean, boolean, boolean]>;
  /**
   * Publicly revealed cards during DEALING: `revealedCards[playerId][i]` is the
   * Card once `flipped[playerId][i]` is true, or `null` while still face-down.
   */
  revealedCards?: Record<string, [Card | null, Card | null, Card | null]>;
  /**
   * Personalized to the receiving socket ONLY during DEALING (never broadcast
   * to other players): the local participant's own 3 dealt cards so they can
   * smoothly drag-peel them locally before latching the flip.
   */
  myCards?: Card[];
  result?: RoundResult;

  // ── Provably-fair (commit–reveal) ──
  /** SHA-256(hostSeed), published when betting opens — locks the deck. */
  deckCommitment?: string;
  /** Host seed, revealed at REVEAL so clients can verify the commitment. */
  hostSeedRevealed?: string;
  /** Player entropy seeds (hex), revealed at REVEAL. Mixed into the shuffle. */
  playerSeeds?: Record<string, string>;
  /** Seat order used to deal — needed to reproduce the per-player deal. */
  dealOrder?: string[];
  /** Optional party-mode modifier active for this round. */
  modifier?: RoundModifier;
  /** Player IDs who placed a bet (used to display "???" stacks in BLIND_BETS). */
  betPlacedIds?: string[];
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  ts: number;
}

export interface ReactionMsg {
  id: string;
  playerId: string;
  name: string;
  emoji: string;
  ts: number;
}

export interface TableSlamMsg {
  id: string;
  playerId: string;
  name: string;
  ts: number;
}

export interface CalloutMsg {
  id: string;
  playerId: string;
  name: string;
  calloutId: string;
  text: string;
  ts: number;
}

export interface SpectatorView {
  id: string;
  name: string;
}

export const SPECTATOR_CAP = 50;

/**
 * The authoritative, broadcastable room state. The host holds the master copy;
 * clients render a mirror. NOTE: the deck/seed and unrevealed hands are NEVER
 * part of this object during betting — only `round.hands` at REVEAL.
 */
export interface RoomState {
  id: string; // room code
  hostId: string;
  caiId: string; // current dealer (= host in MVP)
  status: RoomStatus;
  config: RoomConfig;
  players: PlayerView[];
  /** Watch-only participants (don't hold a seat or balance; can chat/react). */
  spectators: SpectatorView[];
  round: RoundView | null;
  /** Completed rounds (full views with revealed hands), newest first — for replay. */
  history: RoundView[];
  chat: ChatMessage[];
  version: number;
}
