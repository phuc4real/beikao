// @vitest-environment node
// beginRound awaits a Web Crypto SHA-256 commitment; run in Node's realm so
// crypto.subtle accepts the buffer (jsdom's globals fail Node's cross-realm check).
import { afterEach, describe, expect, it } from 'vitest';
import { GameAuthority } from './authority';
import { hasBotParticipant, roundResults } from '../../../cloudflare/src/stats';
import type { RoomState } from './types';
import type { ServerMessage } from '@/network/protocol/messages';

function makeAuthority() {
  let state: RoomState | null = null;
  const errors: ServerMessage[] = [];
  const authority = new GameAuthority({
    roomId: 'BAC-TEST',
    hostId: 'host',
    hostName: 'Cái',
    config: { startingBalance: 1000, minBet: 10, maxBet: 500, bettingSeconds: 999 },
    callbacks: {
      broadcast: (s) => {
        state = s;
      },
      sendTo: (_pid, msg) => {
        if (msg.type === 'ERROR') errors.push(msg);
      },
    },
  });
  return { authority, getState: () => state!, errors };
}

let active: GameAuthority | null = null;
afterEach(() => active?.dispose());

/** Round start is async (it awaits the SHA-256 deck commitment); poll until done. */
async function waitFor(cond: () => boolean, timeout = 2000): Promise<void> {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > timeout) throw new Error('waitFor: timed out');
    await new Promise((r) => setTimeout(r, 5));
  }
}

describe('GameAuthority — Cào cái round', () => {
  it('runs lobby → betting → dealing (synced flips) → reveal and settles zero-sum', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });

    // Closing betting deals face-down cards (DEALING) — NO settlement yet, NO leaked hands!
    let s = getState();
    expect(s.status).toBe('DEALING');
    expect(s.round?.hands).toBeUndefined();
    expect(s.round?.result).toBeUndefined();
    expect(s.round?.flipped?.host).toEqual([false, false, false]);
    expect(s.round?.flipped?.con).toEqual([false, false, false]);
    expect(s.round?.revealedCards?.host).toEqual([null, null, null]);
    expect(s.round?.revealedCards?.con).toEqual([null, null, null]);
    expect(s.players.find((p) => p.id === 'con')!.balance).toBe(1000);

    // Per-socket view gives ONLY the owner their own 3 cards (never the opponent's).
    const conView = authority.getStateFor('con');
    const hostView = authority.getStateFor('host');
    expect(conView.round?.myCards).toHaveLength(3);
    expect(hostView.round?.myCards).toHaveLength(3);
    expect(authority.getStateFor('spectator').round?.myCards).toBeUndefined();

    // Con flips card #0 → synced publicly for card #0 ONLY; cards #1/#2 stay hidden & still DEALING.
    authority.submit('con', { type: 'FLIP_CARD', index: 0 });
    s = getState();
    expect(s.status).toBe('DEALING');
    expect(s.round?.flipped?.con).toEqual([true, false, false]);
    expect(s.round?.revealedCards?.con?.[0]).not.toBeNull();
    expect(s.round?.revealedCards?.con?.[1]).toBeNull();
    expect(s.round?.revealedCards?.host).toEqual([null, null, null]);

    // Con flips remaining cards → STILL DEALING because host hasn't flipped yet!
    authority.submit('con', { type: 'FLIP_ALL' });
    s = getState();
    expect(s.status).toBe('DEALING');
    expect(s.round?.flipped?.con).toEqual([true, true, true]);
    expect(s.round?.result).toBeUndefined();
    expect(s.players.find((p) => p.id === 'con')!.balance).toBe(1000);

    // Host flips all 3 → NOW everyone has flipped → settles to REVEAL!
    authority.submit('host', { type: 'FLIP_ALL' });
    s = getState();
    expect(s.status).toBe('REVEAL');
    expect(s.round?.hands).toBeDefined();
    expect(s.round?.result).toBeDefined();

    const total = s.players.reduce((sum, p) => sum + p.balance, 0);
    expect(total).toBe(2000); // chips are conserved (zero-sum)

    const con = s.players.find((p) => p.id === 'con')!;
    expect([900, 1100]).toContain(con.balance); // lost or won exactly 100
    expect(errors).toHaveLength(0);
  });

  it('auto-reveals and settles when the DEALING deadline passes via tickDeadline', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    expect(getState().status).toBe('DEALING');

    const endsAt = getState().round!.endsAt!;
    expect(authority.tickDeadline(endsAt - 1)).toBe(false);
    expect(getState().status).toBe('DEALING');

    expect(authority.tickDeadline(endsAt)).toBe(true);
    expect(getState().status).toBe('REVEAL');
    expect(getState().round?.result).toBeDefined();
  });

  it('auto-flips a permanently leaving con mid-DEALING so the round still settles', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    authority.submit('host', { type: 'FLIP_ALL' });
    expect(getState().status).toBe('DEALING');

    // Con walks out before flipping → auto-flips their cards & settles the round.
    authority.leave('con');
    const s = getState();
    expect(s.status).toBe('REVEAL');
    expect(s.round?.result).toBeDefined();

    // Departed con's name and post-settle balance are preserved for D1 accounting (never reset to 0).
    const rows = roundResults(s, authority.getDeparted());
    const conRow = rows.find((r) => r.id === 'con')!;
    expect(conRow.name).toBe('Bình');
    expect(conRow.balance).toBe(1000 + conRow.net);
    expect([900, 1100]).toContain(conRow.balance);
  });

  it('preserves a departed con balance when the remaining player finishes flipping later (even after rehydration)', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    expect(getState().status).toBe('DEALING');

    // Con walks out while host has NOT flipped yet → still DEALING.
    authority.leave('con');
    expect(getState().status).toBe('DEALING');
    expect(getState().players.some((p) => p.id === 'con')).toBe(false);

    // Simulate Durable Object eviction & rehydration from persisted snapshot + secrets.
    let rehydratedState: RoomState | null = null;
    const resumed = new GameAuthority({
      roomId: getState().id,
      hostId: getState().hostId,
      hostName: '',
      snapshot: getState(),
      secrets: authority.getSecrets(),
      useTimers: false,
      callbacks: {
        broadcast: (st) => {
          rehydratedState = st;
        },
        sendTo: () => {},
      },
    });

    resumed.submit('host', { type: 'FLIP_ALL' });
    expect(rehydratedState!.status).toBe('REVEAL');

    const rows = roundResults(rehydratedState!, resumed.getDeparted());
    const conRow = rows.find((r) => r.id === 'con')!;
    expect(conRow.name).toBe('Bình');
    expect(conRow.balance).toBe(1000 + conRow.net);
    expect([900, 1100]).toContain(conRow.balance);
  });

  it('stays in betting (not lobby) and notifies when the cái closes with no bets', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    authority.submit('host', { type: 'CLOSE_BETTING' }); // nobody bet yet

    const s = getState();
    expect(s.status).toBe('BETTING'); // did NOT drop to lobby
    expect(s.round).not.toBeNull();
    expect(s.round?.endsAt).toBeNull(); // countdown paused
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'BAD_STATE')).toBe(true);
  });

  it('rejects a bet above balance and a bet from the cái', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'PLACE_BET', amount: 999999 });
    authority.submit('host', { type: 'PLACE_BET', amount: 50 }); // cái cannot bet

    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'BET_REJECTED')).toBe(true);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'NOT_ALLOWED')).toBe(true);
    expect(getState().round?.bets).toEqual({});
  });

  it('will not start a round without a ready con', () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình'); // not ready
    authority.submit('host', { type: 'START_ROUND' });

    expect(getState().status).toBe('LOBBY');
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'BAD_STATE')).toBe(true);
  });

  it('enforces the room capacity', () => {
    const { authority, getState } = makeAuthority();
    active = authority;
    // host + 16 cons would exceed maxPlayers (16). The 16th con (17th seat) is rejected.
    for (let i = 0; i < 16; i++) authority.join(`con${i}`, `P${i}`);
    const connected = getState().players.filter((p) => p.connected).length;
    expect(connected).toBe(16);
  });

  it('seats spectators separately; they can chat but not play', () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('watcher', 'Xem', true);
    let s = getState();
    expect(s.spectators.some((x) => x.id === 'watcher')).toBe(true);
    expect(s.players.some((p) => p.id === 'watcher')).toBe(false);

    // A spectator may chat...
    authority.submit('watcher', { type: 'CHAT', text: 'gl hf' });
    expect(getState().chat.at(-1)?.text).toBe('gl hf');

    // ...but readying up does nothing (not a seated player; no con becomes ready).
    authority.submit('watcher', { type: 'SET_READY', ready: true });
    s = getState();
    expect(s.players.some((p) => p.id === 'watcher')).toBe(false);
    expect(s.players.filter((p) => !p.isCai).some((p) => p.ready)).toBe(false);
  });

  it('falls back to spectator when the room is full', () => {
    const { authority, getState } = makeAuthority();
    active = authority;
    // host + 15 cons = 16 seats (maxPlayers). The next joiner overflows to spectator.
    for (let i = 0; i < 15; i++) authority.join(`con${i}`, `P${i}`);
    authority.join('overflow', 'Muộn'); // not requesting spectator, but room is full
    const s = getState();
    expect(s.players.filter((p) => p.connected)).toHaveLength(16);
    expect(s.spectators.some((x) => x.id === 'overflow')).toBe(true);
  });

  it('only the host may start a round', () => {
    const { authority, getState } = makeAuthority();
    active = authority;
    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('con', { type: 'START_ROUND' }); // con is not the cái
    expect(getState().status).toBe('LOBBY');
  });
});

describe('GameAuthority — permanent leave & host migration', () => {
  it('frees the seat and promotes a new cái when the host leaves', () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.leave('host');

    const s = getState();
    expect(s.players.some((p) => p.id === 'host')).toBe(false);
    expect(s.caiId).toBe('con');
    expect(s.hostId).toBe('con');
    const heir = s.players.find((p) => p.id === 'con')!;
    expect(heir.isCai).toBe(true);
    expect(heir.ready).toBe(true); // the cái is always in
  });

  it('prefers a connected player as the new cái', () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con1', 'Bình');
    authority.join('con2', 'Chi');
    authority.disconnect('con1');
    authority.leave('host');

    expect(getState().caiId).toBe('con2');
  });

  it('aborts a live betting round when the cái leaves (no chips moved)', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    authority.submit('con', { type: 'PLACE_BET', amount: 100 });

    authority.leave('host');

    const s = getState();
    expect(s.status).toBe('LOBBY'); // round aborted, not settled
    expect(s.round).toBeNull();
    expect(s.caiId).toBe('con');
    expect(s.players.find((p) => p.id === 'con')!.balance).toBe(1000); // bet refunded by never settling
  });

  it('a leaving con frees the seat and drops their live stake, keeping the cái', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con1', 'Bình');
    authority.join('con2', 'Chi');
    authority.submit('con1', { type: 'SET_READY', ready: true });
    authority.submit('con2', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    authority.submit('con1', { type: 'PLACE_BET', amount: 100 });

    authority.leave('con1');

    const s = getState();
    expect(s.status).toBe('BETTING'); // the round survives a con leaving
    expect(s.players.some((p) => p.id === 'con1')).toBe(false);
    expect(s.round?.bets['con1']).toBeUndefined();
    expect(s.caiId).toBe('host');
  });

  it('empties the room when the last player leaves (server then deletes it)', () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('watcher', 'Xem', true);
    authority.leave('host');

    expect(getState().players).toHaveLength(0);
  });

  it('removes a leaving spectator', () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('watcher', 'Xem', true);
    authority.leave('watcher');

    expect(getState().spectators).toHaveLength(0);
  });
});

describe('GameAuthority — config updates', () => {
  it('lets the cái retune the stake at REVEAL (table ante control), never mid-BETTING', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('host', { type: 'UPDATE_CONFIG', config: { minBet: 50 } });
    expect(getState().config.minBet).toBe(10); // locked during a live round

    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    expect(getState().status).toBe('DEALING');
    authority.submit('host', { type: 'UPDATE_CONFIG', config: { minBet: 50 } });
    expect(getState().config.minBet).toBe(10); // still locked during DEALING

    authority.submit('con', { type: 'FLIP_ALL' });
    authority.submit('host', { type: 'FLIP_ALL' });
    expect(getState().status).toBe('REVEAL');

    authority.submit('host', { type: 'UPDATE_CONFIG', config: { minBet: 50 } });
    expect(getState().config.minBet).toBe(50);

    authority.submit('con', { type: 'UPDATE_CONFIG', config: { minBet: 99 } });
    expect(getState().config.minBet).toBe(50); // only the cái may
  });

  it('blocks setting or starting a Cào rùa ante above the host balance, and allows backing out from BETTING', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'UPDATE_CONFIG', config: { mode: 'CAO_RUA', minBet: 200 } });
    expect(getState().config.mode).toBe('CAO_RUA');
    expect(getState().config.minBet).toBe(200);

    // Host tries to set ante above their 1000 balance → rejected, config unchanged
    authority.submit('host', { type: 'UPDATE_CONFIG', config: { minBet: 1500 } });
    expect(getState().config.minBet).toBe(200);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'BET_REJECTED')).toBe(true);

    // If host balance drops below current ante (e.g. after losing chips), START_ROUND is blocked
    authority.setBalance('host', 100);
    await authority.submit('host', { type: 'START_ROUND' });
    expect(getState().status).toBe('LOBBY');

    // Lowering ante to an affordable level allows starting, and BACK_TO_LOBBY cleanly exits BETTING
    authority.submit('host', { type: 'UPDATE_CONFIG', config: { minBet: 50 } });
    expect(getState().config.minBet).toBe(50);
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('host', { type: 'BACK_TO_LOBBY' });
    expect(getState().status).toBe('LOBBY');
    expect(getState().round).toBeNull();
  });
});

describe('GameAuthority — seat ↔ spectator switching', () => {
  it('lets a con step back to watch and a spectator take a seat (lobby)', () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'BECOME_SPECTATOR' });
    let s = getState();
    expect(s.players.some((p) => p.id === 'con')).toBe(false);
    expect(s.spectators.some((x) => x.id === 'con')).toBe(true);

    authority.submit('con', { type: 'BECOME_PLAYER' });
    s = getState();
    expect(s.spectators.some((x) => x.id === 'con')).toBe(false);
    const seat = s.players.find((p) => p.id === 'con')!;
    expect(seat.ready).toBe(false); // must opt into the next round explicitly
    expect(seat.name).toBe('Bình'); // keeps the (already unique) name
    expect(errors).toHaveLength(0);
  });

  it('blocks switching in either direction during BETTING', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.join('watcher', 'Xem', true);
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');

    authority.submit('con', { type: 'BECOME_SPECTATOR' });
    authority.submit('watcher', { type: 'BECOME_PLAYER' });

    const s = getState();
    expect(s.players.some((p) => p.id === 'con')).toBe(true); // still seated
    expect(s.spectators.some((x) => x.id === 'watcher')).toBe(true); // still watching
    expect(errors.filter((e) => e.type === 'ERROR' && e.code === 'BAD_STATE')).toHaveLength(2);
  });

  it('allows switching at REVEAL (after the round settles)', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.join('watcher', 'Xem', true);
    authority.submit('con', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    authority.submit('con', { type: 'PLACE_BET', amount: 100 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    expect(getState().status).toBe('DEALING');
    authority.submit('con', { type: 'FLIP_ALL' });
    authority.submit('host', { type: 'FLIP_ALL' });
    expect(getState().status).toBe('REVEAL');

    authority.submit('con', { type: 'BECOME_SPECTATOR' });
    authority.submit('watcher', { type: 'BECOME_PLAYER' });

    const s = getState();
    expect(s.spectators.some((x) => x.id === 'con')).toBe(true);
    expect(s.players.some((p) => p.id === 'watcher')).toBe(true);
  });

  it('never lets the cái become a spectator, nor seats past capacity', () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    // Fill the table (host + 15 cons = 16 = maxPlayers); overflow watches.
    for (let i = 0; i < 15; i++) authority.join(`con${i}`, `P${i}`);

    authority.submit('host', { type: 'BECOME_SPECTATOR' });
    expect(getState().players.some((p) => p.isCai)).toBe(true);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'NOT_ALLOWED')).toBe(true);

    authority.join('watcher', 'Xem', true);
    authority.submit('watcher', { type: 'BECOME_PLAYER' });

    const s = getState();
    expect(s.players.some((p) => p.id === 'watcher')).toBe(false); // no free seat
    expect(s.spectators.some((x) => x.id === 'watcher')).toBe(true);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'ROOM_FULL')).toBe(true);
  });
});

describe('GameAuthority — Bots & Party Mode', () => {
  it('supports adding/removing up to 3 bots in LOBBY and rejects non-hosts', () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('con', { type: 'ADD_BOT' });
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'NOT_ALLOWED')).toBe(true);

    authority.submit('host', { type: 'ADD_BOT' });
    authority.submit('host', { type: 'ADD_BOT' });
    authority.submit('host', { type: 'ADD_BOT' });
    authority.submit('host', { type: 'ADD_BOT' }); // 4th rejected
    expect(getState().players.filter((p) => p.isBot)).toHaveLength(3);
    expect(hasBotParticipant(getState())).toBe(true);

    const oneBotId = getState().players.find((p) => p.isBot)!.id;
    authority.submit('host', { type: 'REMOVE_BOT', botId: oneBotId });
    expect(getState().players.filter((p) => p.isBot)).toHaveLength(2);
    expect(getState().players.some((p) => p.id === oneBotId)).toBe(false);
  });

  it('never promotes a bot to cái when the last human leaves, and filters bots from D1 roundResults', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.submit('host', { type: 'ADD_BOT' });
    const botId = getState().players.find((p) => p.isBot)!.id;
    // Simulate bot running low before round start → refillBots restores balance
    authority.setBalance(botId, 5);

    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    const botAfterStart = getState().players.find((p) => p.id === botId)!;
    expect(botAfterStart.balance).toBeGreaterThanOrEqual(100);

    authority.submit(botId, { type: 'PLACE_BET', amount: 50 });
    authority.submit('host', { type: 'CLOSE_BETTING' });
    expect(getState().status).toBe('DEALING');
    authority.submit(botId, { type: 'FLIP_ALL' });
    authority.submit('host', { type: 'FLIP_ALL' });
    expect(getState().status).toBe('REVEAL');

    const rows = roundResults(getState());
    expect(rows.some((r) => r.id === botId)).toBe(false);
    expect(rows.some((r) => r.id === 'host')).toBe(true);

    // Human leaves → bot must NOT become cái / host
    authority.leave('host');
    expect(authority.hasHumanPlayers()).toBe(false);
    expect(getState().players.find((p) => p.id === botId)?.isCai).toBe(false);
  });

  it('masks opponent stakes in BLIND_BETS via getStateFor and shortens endsAt in TURBO_BET', async () => {
    const { authority, getState } = makeAuthority();
    active = authority;

    authority.join('con1', 'An');
    authority.join('con2', 'Bình');
    authority.submit('con1', { type: 'SET_READY', ready: true });
    authority.submit('con2', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'UPDATE_CONFIG', config: { partyMode: true, bettingSeconds: 30 } });

    // Force a round with BLIND_BETS or TURBO_BET check on the state view
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    const s = getState();
    expect(s.round?.modifier).toBeDefined();
    if (s.round?.modifier === 'TURBO_BET') {
      expect(s.round.endsAt! - Date.now()).toBeLessThanOrEqual(8500);
    }

    authority.submit('con1', { type: 'PLACE_BET', amount: 120 });
    if (s.round?.modifier === 'BLIND_BETS') {
      const con2View = authority.getStateFor('con2');
      const con1View = authority.getStateFor('con1');
      expect(con1View.round?.bets.con1).toBe(120);
      expect(con2View.round?.bets.con1).toBeUndefined();
      expect(con2View.round?.betPlacedIds).toContain('con1');
    }
  });
});

describe('GameAuthority — Host Moderation (Kick & Transfer Cái)', () => {
  it('allows host to kick others in LOBBY and blocks self-kick, non-host, and mid-round kick', async () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con1', 'An');
    authority.join('con2', 'Bình');

    // Non-host cannot kick
    authority.submit('con1', { type: 'KICK_PLAYER', targetId: 'con2' });
    expect(getState().players.some((p) => p.id === 'con2')).toBe(true);

    // Host cannot self-kick
    authority.submit('host', { type: 'KICK_PLAYER', targetId: 'host' });
    expect(getState().players.some((p) => p.id === 'host')).toBe(true);

    // Host kicks con2 in LOBBY
    authority.submit('host', { type: 'KICK_PLAYER', targetId: 'con2' });
    expect(getState().players.some((p) => p.id === 'con2')).toBe(false);

    // Cannot kick mid-BETTING
    authority.submit('con1', { type: 'SET_READY', ready: true });
    authority.submit('host', { type: 'START_ROUND' });
    await waitFor(() => getState().status === 'BETTING');
    authority.submit('host', { type: 'KICK_PLAYER', targetId: 'con1' });
    expect(getState().players.some((p) => p.id === 'con1')).toBe(true);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'BAD_STATE')).toBe(true);
  });

  it('transfers cái + host only to connected human players in LOBBY', () => {
    const { authority, getState, errors } = makeAuthority();
    active = authority;

    authority.join('con', 'Bình');
    authority.submit('host', { type: 'ADD_BOT' });
    const botId = getState().players.find((p) => p.isBot)!.id;

    // Cannot transfer to a bot
    authority.submit('host', { type: 'TRANSFER_CAI', targetId: botId });
    expect(getState().caiId).toBe('host');

    // Cannot transfer to offline player
    authority.disconnect('con');
    authority.submit('host', { type: 'TRANSFER_CAI', targetId: 'con' });
    expect(getState().caiId).toBe('host');

    // Reconnect and transfer succeeds
    authority.join('con', 'Bình');
    authority.submit('host', { type: 'TRANSFER_CAI', targetId: 'con' });
    const s = getState();
    expect(s.caiId).toBe('con');
    expect(s.hostId).toBe('con');
    expect(s.players.find((p) => p.id === 'con')?.isCai).toBe(true);
    expect(s.players.find((p) => p.id === 'host')?.isCai).toBe(false);
    expect(errors.some((e) => e.type === 'ERROR' && e.code === 'NOT_ALLOWED')).toBe(true);
  });
});
