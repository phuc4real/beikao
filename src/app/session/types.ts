import type { CalloutId, Intention, ServerMessage } from '@/network/protocol/messages';
import type { CalloutMsg, ReactionMsg, RoomState, TableSlamMsg } from '@/features/room/types';

export type ConnStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error';

export interface SessionHooks {
  onState: (state: RoomState) => void;
  onServerMessage: (msg: ServerMessage) => void;
  onStatus: (status: ConnStatus, detail?: string) => void;
  /**
   * An ephemeral table reaction relayed by RoomDO — not part of authoritative
   * room state and never persisted or replayed.
   */
  onReaction: (reaction: ReactionMsg) => void;
  onTableSlam?: (slam: TableSlamMsg) => void;
  onCallout?: (callout: CalloutMsg) => void;
  onLatency?: (rttMs: number | null) => void;
}

export interface Session {
  readonly isHost: boolean;
  /** This client's stable player id (known after WELCOME for clients). */
  getPlayerId(): string;
  /**
   * Send an intention to the authority. The returned promise resolves once the
   * server has responded (the state echo is applied via the `onState` hook), so
   * callers can show a pending state for the duration of the round trip.
   */
  send(intention: Intention): Promise<void>;
  /**
   * Send an ephemeral reaction over the room WebSocket. The DO relays it to all
   * sockets including the sender (so clients do not echo locally).
   */
  sendReaction(emoji: string): void;
  sendTableSlam(): void;
  sendCallout(id: CalloutId): void;
  /** Tear down the connection / authority. */
  leave(): void;
}
