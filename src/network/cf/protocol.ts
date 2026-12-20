// Cloudflare WebSocket protocol — the single framing shared by the Room Durable
// Object (server) and CloudflareSession (client). One socket per room replaces
// three Supabase Realtime mechanisms (postgres_changes + presence + broadcast).
// See cloudflare_migration_plan.md §6.
//
// Lives in src/ so both sides import the SAME types: the DO imports it via the
// `@/` alias (wrangler bundles src/ directly), the client imports it normally.

import type { CalloutId, Intention, ServerMessage } from '@/network/protocol/messages';
import type { CalloutMsg, ReactionMsg, RoomConfig, RoomState, TableSlamMsg } from '@/features/room/types';

/** Client → server frames (sent over the room WS). */
export type ClientFrame =
  /**
   * First frame on every connection. The DO verifies `token` (a signed uid),
   * then creates the room (role 'host', first connection) or JOINs an existing
   * one (idempotent — re-seats by the verified player id on reconnect).
   */
  | {
      t: 'HELLO';
      token: string;
      name: string;
      role: 'host' | 'client';
      spectator?: boolean;
      /** Host-only, create-time: initial config + discovery metadata. */
      config?: Partial<RoomConfig>;
      isPublic?: boolean;
      roomName?: string;
      initialBots?: number;
      /** Optional 4-digit room PIN (stored privately in DO storage; never in RoomState). */
      pin?: string;
    }
  /** A game intention — re-validated by `intentionSchema` server-side. */
  | { t: 'INTENT'; intention: Intention }
  /** Heartbeat ping (fast-path outside DO enqueue). */
  | { t: 'PING'; ts: number }
  /** Ephemeral reaction — relayed to peers, never touches the authority. */
  | { t: 'REACTION'; emoji: string }
  /** Ephemeral table slam — rate-limited server-side, relayed to all sockets. */
  | { t: 'TABLE_SLAM' }
  /** Ephemeral quick callout bubble above the sender's seat. */
  | { t: 'CALLOUT'; id: CalloutId }
  /** Explicit in-app leave (permanent frees the seat); plain socket close = disconnect. */
  | { t: 'LEAVE'; permanent?: boolean };

/** Server → client frames. Maps onto the existing SessionHooks. */
export type ServerFrame =
  /** Latest authoritative state (replaces the postgres_changes payload) → onState. */
  | { t: 'STATE'; state: RoomState }
  /** A targeted ServerMessage (WELCOME/ERROR/SNAPSHOT/CLOSED) → onServerMessage. */
  | { t: 'SERVER'; msg: ServerMessage }
  /** A relayed table reaction (incl. the sender's own echo) → onReaction. */
  | { t: 'REACTION'; reaction: ReactionMsg }
  /** A relayed table slam event → onTableSlam. */
  | { t: 'TABLE_SLAM'; slam: TableSlamMsg }
  /** A relayed quick callout event → onCallout. */
  | { t: 'CALLOUT'; callout: CalloutMsg }
  /** Heartbeat pong echoed immediately with the client's timestamp. */
  | { t: 'PONG'; ts: number };
