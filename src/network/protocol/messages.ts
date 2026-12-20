import { z } from 'zod';
import type { RoomState } from '@/features/room/types';

export const PROTOCOL_VERSION = 1 as const;

/**
 * The fixed emoji palette for table reactions. Reactions are ephemeral and
 * relayed directly by `RoomDO` (never touching `GameAuthority`), so the palette
 * is validated on both client (`CloudflareSession`) and server (`RoomDO`).
 */
export const REACTIONS = ['😂', '🔥', '😱', '👏', '😎', '💰', '😭', '🎉'] as const;

export const CALLOUTS = [
  { id: 'nan_le', text: 'Nặn lẹ đi!' },
  { id: 'than_bai', text: 'Thần Bài nhập!' },
  { id: 'kiem_bai', text: 'Kiểm bài!' },
  { id: 'toang', text: 'Toang rồi!' },
  { id: 'tu_tin', text: 'Tự tin lên!' },
  { id: 'an_du', text: 'Ăn đủ!' },
] as const;

export type CalloutId = (typeof CALLOUTS)[number]['id'];

/**
 * Client → Host intentions. Clients only ever express what they *want*; the
 * host computes all outcomes. Every payload is validated with these schemas on
 * arrival, so a malformed or malicious message is dropped, never applied.
 */
export const intentionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('JOIN'), name: z.string().trim().min(1).max(20), spectator: z.boolean().optional() }),
  // Seat ↔ spectator switching between rounds (LOBBY/REVEAL, never mid-betting).
  z.object({ type: z.literal('BECOME_SPECTATOR') }),
  z.object({ type: z.literal('BECOME_PLAYER') }),
  z.object({ type: z.literal('SET_READY'), ready: z.boolean() }),
  z.object({ type: z.literal('PLACE_BET'), amount: z.number().int().positive() }),
  z.object({ type: z.literal('CLEAR_BET') }),
  z.object({ type: z.literal('START_ROUND') }),
  z.object({ type: z.literal('CLOSE_BETTING') }),
  z.object({ type: z.literal('FLIP_CARD'), index: z.union([z.literal(0), z.literal(1), z.literal(2)]) }),
  z.object({ type: z.literal('FLIP_ALL') }),
  z.object({ type: z.literal('NEXT_ROUND') }),
  z.object({ type: z.literal('BACK_TO_LOBBY') }),
  z.object({ type: z.literal('ADD_BOT') }),
  z.object({ type: z.literal('REMOVE_BOT'), botId: z.string().min(1).optional() }),
  z.object({ type: z.literal('KICK_PLAYER'), targetId: z.string().min(1) }),
  z.object({ type: z.literal('TRANSFER_CAI'), targetId: z.string().min(1) }),
  z.object({ type: z.literal('SYNC_WALLET') }),
  z.object({ type: z.literal('CHAT'), text: z.string().trim().min(1).max(200) }),
  z.object({ type: z.literal('PLAYER_SEED'), seed: z.string().regex(/^[0-9a-f]+$/i).min(8).max(128) }),
  z.object({
    type: z.literal('UPDATE_CONFIG'),
    config: z.object({
      mode: z.enum(['CAO_CAI', 'CAO_RUA']).optional(),
      minBet: z.number().int().positive().optional(),
      maxBet: z.number().int().positive().optional(),
      bettingSeconds: z.number().int().min(5).max(120).optional(),
      startingBalance: z.number().int().positive().optional(),
      baTienPayout: z.number().min(1).max(10).optional(),
      caoPayout: z.number().min(1).max(10).optional(),
      allowRebuy: z.boolean().optional(),
      maxPlayers: z.number().int().min(2).max(16).optional(),
      partyMode: z.boolean().optional(),
    }),
  }),
  z.object({ type: z.literal('REQUEST_SNAPSHOT') }),
]);
export type Intention = z.infer<typeof intentionSchema>;

/** Host → Client messages. Typed; the `type` discriminator is checked on receipt. */
export type ServerMessage =
  | { v: 1; type: 'WELCOME'; playerId: string; roomId: string }
  | { v: 1; type: 'SNAPSHOT'; state: RoomState }
  | { v: 1; type: 'ERROR'; code: ServerErrorCode; reason: string }
  | { v: 1; type: 'CLOSED'; reason: string };

export type ServerErrorCode =
  | 'ROOM_FULL'
  | 'NAME_TAKEN'
  | 'BET_REJECTED'
  | 'NOT_ALLOWED'
  | 'BAD_STATE'
  | 'VERSION_MISMATCH'
  | 'PIN_REQUIRED'
  | 'WRONG_PIN';
