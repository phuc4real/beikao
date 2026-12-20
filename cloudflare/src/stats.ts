// Pure helper to build per-player result rows for a just-settled round (input
// to recordRoundResult in d1.ts). Persists the post-settle balance so chips
// follow the player across rooms. Detected on the DEALING → REVEAL transition.
// Server-side bots are always excluded from D1 profiles and ranked stats.

import type { RoomState } from '@/features/room/types';

export interface RoundResultRow {
  id: string;
  name: string;
  net: number;
  balance: number;
}

export interface DepartedSnapshot {
  name: string;
  balance: number;
}

function isBotId(id: string): boolean {
  return id.startsWith('bot:');
}

/** True when any participant in the current/settled round or table is a bot. */
export function hasBotParticipant(state: RoomState): boolean {
  if (state.players.some((p) => p.isBot || isBotId(p.id))) return true;
  if (state.round?.dealOrder?.some((id) => isBotId(id))) return true;
  return false;
}

export function roundResults(
  state: RoomState,
  departed?: Readonly<Record<string, DepartedSnapshot>>,
): RoundResultRow[] {
  const deltas = state.round?.result?.deltas;
  if (!deltas) return [];
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const rows: RoundResultRow[] = [];
  for (const [id, net] of Object.entries(deltas)) {
    const p = byId.get(id);
    if (p?.isBot || isBotId(id)) continue;
    if (p) rows.push({ id, name: p.name, net, balance: p.balance });
    else {
      const left = departed?.[id];
      rows.push({ id, name: left?.name ?? 'Người chơi', net, balance: left?.balance ?? 0 });
    }
  }
  return rows;
}
