import { useEffect, useRef, useState } from 'react';
import { selectMe, useGame } from '@/app/store/store';
import { Button, GoldRule, GoldText } from '@/components/ui';
import { TableCard } from '@/components/TableCard';
import { handLabel, isCaoHand } from '@/components/handLabel';
import { seatOutcome } from '@/components/table/outcome';
import { ANIM } from '@/config/animation';
import { formatChips } from '@/utils/money';
import { playChipRollTick } from '@/utils/sound';
import type { PlayerView, RoundView } from '@/features/room/types';

const EMPTY_PLAYERS: PlayerView[] = [];

/**
 * The design's Result screen, adapted to multiplayer reality: a dismissible
 * overlay on the table once the result lands (the cái drives "Chơi tiếp", so
 * there is no route change). Appears after the flip choreography finishes;
 * unmounts automatically when the next round starts (status → BETTING).
 */
export function ResultOverlay({
  round,
  ready = true,
  settleDelayMs = 600,
}: {
  round: RoundView;
  ready?: boolean;
  /** How long after `ready` becomes true to wait (lets opponents finish flipping). */
  settleDelayMs?: number;
}) {
  const me = useGame(selectMe);
  const players = useGame((s) => s.room?.players ?? EMPTY_PLAYERS);
  const mode = useGame((s) => s.room?.config.mode ?? 'CAO_CAI');
  const minBet = useGame((s) => s.room?.config.minBet ?? 10);
  const isHost = useGame((s) => s.isHost());
  const nextRound = useGame((s) => s.nextRound);
  const backToLobby = useGame((s) => s.backToLobby);
  const nextPending = useGame((s) => s.pending.next);
  const lobbyPending = useGame((s) => s.pending.lobby);

  const result = round.result;

  // Wait until the player finishes flipping their 3 cards (`ready`), then let
  // opponents finish their staggered reveal flip + drama beat before opening.
  const [shown, setShown] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const roundNumber = round.roundNumber;
  const hasResult = !!result;
  const delayRef = useRef(settleDelayMs);
  delayRef.current = settleDelayMs;

  useEffect(() => {
    setShown(false);
    setDismissed(false);
  }, [roundNumber]);

  useEffect(() => {
    if (!hasResult || !ready) {
      setShown(false);
      return;
    }
    const t = setTimeout(() => setShown(true), delayRef.current);
    return () => clearTimeout(t);
  }, [hasResult, ready, roundNumber]);

  const delta = me && result ? (result.deltas[me.id] ?? 0) : 0;
  const animatedDelta = useRollingDelta(delta, !!result && shown && !dismissed, 220, ANIM.chipRollMs);

  if (!result || !shown || dismissed) return null;

  const myHand = me ? round.hands?.[me.id] : undefined;
  const outcome = me ? seatOutcome(me, round) : null;
  const won = outcome === 'win';
  const lost = outcome === 'lose';

  const pot = Object.values(round.bets).reduce((a, v) => a + v, 0);
  const cai = players.find((p) => p.isCai);
  const ruaBlocked =
    mode === 'CAO_RUA' &&
    ((cai != null && cai.balance < minBet) ||
      players.filter((p) => p.connected && (p.ready || p.isCai) && p.balance >= minBet).length < 2);
  const ruaWinner = result.potWinner ? players.find((p) => p.id === result.potWinner) : undefined;
  const nameOf = (id?: string) => players.find((p) => p.id === id)?.name ?? '—';

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onClick={() => setDismissed(true)}>
      {won && <div className="result-rays" />}
      <div
        className="panel panel-gilt relative z-10 flex w-full max-w-md animate-pop flex-col items-center px-8 pb-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ribbon overlapping the top edge (0ms) */}
        <div className="-mt-4 mb-2 animate-fade-up" style={{ animationDelay: '0ms', animationFillMode: 'both' }}>
          <div className={`result-ribbon ${won ? 'win' : lost ? 'lose' : 'neutral'}`}>
            {won ? 'THẮNG LỚN' : lost ? 'THUA CUỘC' : 'KẾT QUẢ'}
          </div>
        </div>

        <h1 className="my-2 animate-fade-up font-display text-3xl font-extrabold leading-tight" style={{ animationDelay: '120ms', animationFillMode: 'both' }}>
          {won ? <GoldText>Chúc mừng!</GoldText> : lost ? <span className="text-pearl-2">May mắn lần sau</span> : <span className="text-pearl">Ván {round.roundNumber}</span>}
        </h1>

        {myHand && (
          <div className="my-3 flex animate-fade-up items-end" style={{ animationDelay: '120ms', animationFillMode: 'both' }}>
            {[0, 1, 2].map((i) => (
              <div
                key={`result-${round.roundNumber}-${i}`}
                className="hand-card cw-md"
                style={{ transform: `rotate(${(i - 1) * 7}deg)`, zIndex: i }}
              >
                <TableCard
                  card={myHand.cards[i]}
                  revealed
                  size="md"
                  flipDelayMs={i * ANIM.cardFlipStaggerMs + ANIM.replayLeadMs}
                  className={isCaoHand(myHand) ? 'card-cao' : won ? 'card-glow' : lost ? 'card-dim' : ''}
                />
              </div>
            ))}
          </div>
        )}

        {myHand && (
          <div
            className={`result-pts my-2 animate-fade-up font-display text-lg font-bold text-pearl ${isCaoHand(myHand) ? 'cao' : ''}`}
            style={{ animationDelay: '120ms', animationFillMode: 'both' }}
          >
            {myHand.baTien ? 'BA TIÊN' : myHand.score === 9 ? 'CÀO CHÍN — 9 điểm' : handLabel(myHand)}
          </div>
        )}

        <GoldRule className="my-3 w-full" />

        <div className="mb-5 flex w-full flex-col gap-3 text-sm">
          {mode === 'CAO_RUA' ? (
            <>
              <ResultRow k="Người thắng">
                {ruaWinner ? (
                  <>
                    {ruaWinner.id === me?.id ? 'Bạn' : ruaWinner.name}
                    {round.hands?.[ruaWinner.id] && <> · {handLabel(round.hands[ruaWinner.id]!)}</>}
                  </>
                ) : (
                  '—'
                )}
              </ResultRow>
              <ResultRow k="Tổng cược">
                <GoldText className="font-bold">{formatChips(pot)}</GoldText>
              </ResultRow>
            </>
          ) : (
            <>
              <ResultRow k="Cái">
                {nameOf(cai?.id)}
                {cai && round.hands?.[cai.id] && <> · {handLabel(round.hands[cai.id]!)}</>}
              </ResultRow>
              {me && !me.isCai && (
                <ResultRow k="Cược của bạn">{formatChips(round.bets[me.id] ?? 0)}</ResultRow>
              )}
            </>
          )}

          {me && delta !== 0 && (
            <div className="animate-fade-up" style={{ animationDelay: '220ms', animationFillMode: 'both' }}>
              <ResultRow k={delta > 0 ? 'Bạn nhận' : 'Bạn mất'}>
                <span className={`font-display text-2xl font-extrabold ${delta > 0 ? 'text-jade' : 'text-[#d9706f]'}`}>
                  {animatedDelta > 0 ? '+' : ''}
                  {formatChips(animatedDelta)}
                </span>
              </ResultRow>
            </div>
          )}
        </div>

        <div className="flex w-full animate-fade-up gap-2" style={{ animationDelay: '380ms', animationFillMode: 'both' }}>
          {isHost ? (
            <>
              <Button variant="ghost" className="flex-1" onClick={backToLobby} loading={lobbyPending} disabled={nextPending}>
                Về sảnh
              </Button>
              {ruaBlocked ? (
                <Button className="flex-1" onClick={() => setDismissed(true)}>
                  Đổi mức cược
                </Button>
              ) : (
                <Button className="flex-1" onClick={nextRound} loading={nextPending} disabled={lobbyPending}>
                  Chơi tiếp →
                </Button>
              )}
            </>
          ) : (
            <Button variant="ghost" className="flex-1" onClick={() => setDismissed(true)}>
              Đóng — chờ cái mở ván mới
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function useRollingDelta(target: number, active: boolean, delayMs: number, durationMs: number): number {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active || target === 0) {
      setVal(target);
      return;
    }
    setVal(0);
    let raf = 0;
    let lastTickAt = 0;
    let step = 0;
    const startTimer = setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs);
        const e = 1 - Math.pow(1 - t, 3);
        setVal(Math.round(target * e));
        if (now - lastTickAt >= 55 && t < 1) {
          lastTickAt = now;
          playChipRollTick(step++);
        }
        if (t < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delayMs);
    return () => {
      clearTimeout(startTimer);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target, active, delayMs, durationMs]);
  return val;
}

function ResultRow({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="shrink-0 text-pearl/60">{k}</span>
      <span className="text-right font-display font-bold text-pearl">{children}</span>
    </div>
  );
}
