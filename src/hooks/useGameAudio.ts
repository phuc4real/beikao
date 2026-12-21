import { useEffect, useRef } from 'react';
import { ANIM } from '@/config/animation';
import { isCaoHand } from '@/components/handLabel';
import { seatOutcome } from '@/components/table/outcome';
import {
  playCaoJackpot,
  playCardDeal,
  playCardFlip,
  playChatPop,
  playChipClick,
  playLose,
  playReaction,
  playShuffle,
  playWin,
  setBgmScene,
  stopStinger,
} from '@/utils/sound';
import type { PlayerView, ReactionMsg, RoomState, RoomStatus } from '@/features/room/types';

function countFlipped(mask?: readonly [boolean, boolean, boolean]): number {
  if (!mask) return 0;
  return (mask[0] ? 1 : 0) + (mask[1] ? 1 : 0) + (mask[2] ? 1 : 0);
}

/**
 * Centralized game-table audio observer (shared by both 3D & 2D views so sounds
 * never fire twice). Seeds its refs from the initial snapshot on mount so
 * joining or reloading mid-round never replays stale win/lose/chat effects.
 */
export function useGameAudio(
  room: RoomState,
  me: PlayerView | undefined,
  reactions: ReactionMsg[],
  settleBeatMs: number,
): void {
  const prevStatusRef = useRef<RoomStatus>(room.status);
  const prevRoundRef = useRef<number | null>(room.round?.roundNumber ?? null);
  const prevBetsRef = useRef<Record<string, number>>({ ...(room.round?.bets ?? {}) });
  const prevFlippedRef = useRef<Record<string, number>>(
    Object.fromEntries(Object.entries(room.round?.flipped ?? {}).map(([k, v]) => [k, countFlipped(v)])),
  );
  const prevChatIdRef = useRef<string | null>(room.chat.at(-1)?.id ?? null);
  const prevReactionIdRef = useRef<string | null>(reactions.at(-1)?.id ?? null);

  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const schedule = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  };

  const clearScheduled = () => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current.clear();
  };

  useEffect(
    () => () => {
      clearScheduled();
      stopStinger(0.15);
    },
    [],
  );

  // Switch BGM dynamically between quiet room Lobby, standard Table groove, and Party Swing
  useEffect(() => {
    if (room.status === 'LOBBY') {
      setBgmScene('lobby');
    } else if (room.config.partyMode) {
      setBgmScene('party');
    } else {
      setBgmScene('table');
    }
  }, [room.status, room.config.partyMode]);

  // Round phase transitions: shuffle, deal cascade, card flips, reveal outcome
  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    const prevRound = prevRoundRef.current;
    const nextStatus = room.status;
    const nextRound = room.round?.roundNumber ?? null;

    prevStatusRef.current = nextStatus;
    prevRoundRef.current = nextRound;

    if (nextStatus === 'BETTING' && (prevStatus !== 'BETTING' || prevRound !== nextRound)) {
      clearScheduled();
      stopStinger(0.14);
      playShuffle();
    }

    if (nextStatus === 'BETTING' && room.round) {
      const prevBets = prevBetsRef.current;
      const nextBets = room.round.bets;
      let someoneBet = false;
      for (const [pid, amt] of Object.entries(nextBets)) {
        if (pid === me?.id) continue; // self bet plays playChipStack on button press
        if (amt > 0 && amt !== (prevBets[pid] ?? 0)) {
          someoneBet = true;
          break;
        }
      }
      if (someoneBet) playChipClick();
      prevBetsRef.current = { ...nextBets };
    } else {
      prevBetsRef.current = {};
    }

    if (nextStatus === 'DEALING' && prevStatus !== 'DEALING' && room.round) {
      const totalCards = Math.min(12, Math.max(3, room.players.length * 3));
      for (let i = 0; i < totalCards; i++) {
        schedule(() => playCardDeal(), i * ANIM.dealStepMs);
      }
    }

    if (nextStatus === 'DEALING' && room.round?.flipped) {
      const prevFlipped = prevFlippedRef.current;
      const nextFlipped: Record<string, number> = {};
      for (const [pid, mask] of Object.entries(room.round.flipped)) {
        const prevCount = prevFlipped[pid] ?? 0;
        const currCount = countFlipped(mask);
        nextFlipped[pid] = currCount;
        if (currCount > prevCount) {
          const isSelf = pid === me?.id;
          for (let idx = prevCount; idx < currCount; idx++) {
            const flipIndex = Math.min(2, idx) as 0 | 1 | 2;
            const delay = (idx - prevCount) * 65;
            if (delay === 0) playCardFlip(isSelf, flipIndex);
            else schedule(() => playCardFlip(isSelf, flipIndex), delay);
          }
        }
      }
      prevFlippedRef.current = nextFlipped;
    } else {
      prevFlippedRef.current = {};
    }

    if (nextStatus === 'REVEAL' && prevStatus !== 'REVEAL' && room.round) {
      const roundSnap = room.round;
      const meSnap = me;
      schedule(() => {
        if (!meSnap || !roundSnap.result) return;
        const myHand = roundSnap.hands?.[meSnap.id];
        const outcome = seatOutcome(meSnap, roundSnap);
        const isPotWinner = roundSnap.result.potWinner === meSnap.id;
        const isJackpot = isPotWinner || (outcome === 'win' && !!myHand && isCaoHand(myHand));
        if (isJackpot) playCaoJackpot();
        else if (outcome === 'win') playWin();
        else if (outcome === 'lose') playLose();
      }, settleBeatMs);
    }
  }, [room, me, settleBeatMs]);

  // Incoming chat message pop (skip own messages)
  useEffect(() => {
    const tail = room.chat.at(-1);
    if (!tail) return;
    if (tail.id === prevChatIdRef.current) return;
    prevChatIdRef.current = tail.id;
    if (tail.playerId !== me?.id) playChatPop();
  }, [room.chat, me?.id]);

  // Incoming reaction pop
  useEffect(() => {
    const tail = reactions.at(-1);
    if (!tail) return;
    if (tail.id === prevReactionIdRef.current) return;
    prevReactionIdRef.current = tail.id;
    playReaction();
  }, [reactions]);
}
