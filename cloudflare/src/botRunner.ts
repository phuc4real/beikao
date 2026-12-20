// Server-side bot action planner for RoomDO.
// Uses crypto.getRandomValues exclusively (never Math.random).
// Bots submit normal GameAuthority intentions and never see hidden cards.

import type { RoomState } from '@/features/room/types';
import type { Intention } from '@/network/protocol/messages';

// Mirrors ANIM.dealStepMs / ANIM.dealFlightMs without pulling DOM files into the Worker bundle.
const DEAL_STEP_MS = 55;
const DEAL_FLIGHT_MS = 360;
function estimateDealSpanMs(playerCount: number): number {
  return 3 * playerCount * DEAL_STEP_MS + DEAL_FLIGHT_MS;
}

export interface BotAction {
  at: number;
  botId: string;
  roundNumber: number;
  intention: Intention;
}

function randInt(min: number, max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const span = Math.max(1, max - min + 1);
  return min + (buf[0]! % span);
}

/**
 * Plan bot intentions for the newly entered phase (`BETTING` or `DEALING`).
 * Returns actions sorted chronologically by `at` for DO alarm multiplexing.
 */
export function planBotActionsForPhase(state: RoomState, nowMs: number): BotAction[] {
  const round = state.round;
  if (!round) return [];
  const bots = state.players.filter((p) => p.isBot && p.connected);
  if (bots.length === 0) return [];

  const actions: BotAction[] = [];

  if (state.status === 'BETTING' && state.config.mode === 'CAO_CAI') {
    const { minBet, maxBet } = state.config;
    const mults = [1, 2, 3, 5, 10];
    for (const bot of bots) {
      if (bot.isCai || (round.bets[bot.id] ?? 0) > 0) continue;
      if (bot.balance < minBet) continue;
      const cap = Math.min(maxBet, bot.balance);
      const valid = mults.map((m) => m * minBet).filter((v) => v >= minBet && v <= cap);
      const amount = valid.length > 0 ? valid[randInt(0, valid.length - 1)]! : minBet;
      actions.push({
        at: nowMs + randInt(900, 2200),
        botId: bot.id,
        roundNumber: round.roundNumber,
        intention: { type: 'PLACE_BET', amount },
      });
    }
  } else if (state.status === 'DEALING' && round.flipped) {
    const startBase = nowMs + Math.min(2200, estimateDealSpanMs(state.players.length) + 450);
    for (const bot of bots) {
      const mask = round.flipped[bot.id];
      if (!mask) continue;
      let t = startBase + randInt(250, 900);
      for (const idx of [0, 1, 2] as const) {
        if (mask[idx]) continue;
        actions.push({
          at: t,
          botId: bot.id,
          roundNumber: round.roundNumber,
          intention: { type: 'FLIP_CARD', index: idx },
        });
        t += randInt(700, 1400);
      }
    }
  }

  actions.sort((a, b) => a.at - b.at);
  return actions;
}
