import { selectMe, useGame } from '@/app/store/store';
import { evaluateHand } from '@/features/cao';
import { DEALING_TIMEOUT_MS } from '@/features/room/authority';
import { TableCard } from '@/components/TableCard';
import { IconCrown, IconTrophy } from '@/components/Icons';
import { Button, GoldText } from '@/components/ui';
import { handLabel, isCaoHand } from '@/components/handLabel';
import { TimerRing } from './TimerRing';
import { DEAL_STEP_MS } from './seatGeometry';
import { formatChips } from '@/utils/money';
import type { PlayerView, RoomStatus, RoundView } from '@/features/room/types';

const EMPTY_PLAYERS: PlayerView[] = [];

/**
 * The local player's hand & readout during DEALING and REVEAL (both 3D and 2D):
 * - During `DEALING`: cards are dealt face-down; the user flips each card
 *   (click/drag in 3D, click in 2D, or "Lật tất cả"), syncing every flip to
 *   all connected devices. Once YOU flip all 3, shows your own hand score plus
 *   a live waiting indicator until all other players finish flipping.
 * - During `REVEAL`: everyone has flipped and the server settled — shows final
 *   score, WIN/LOSE outcome, and ±chip delta.
 */
export function MyHandBar({
  round,
  status,
  mode3d = false,
  flippedMask,
  onFlipCard,
  onFlipAll,
}: {
  round: RoundView;
  status: RoomStatus;
  mode3d?: boolean;
  flippedMask: [boolean, boolean, boolean];
  onFlipCard: (cardIndex: 0 | 1 | 2) => void;
  onFlipAll: () => void;
}) {
  const me = useGame(selectMe);
  const players = useGame((s) => s.room?.players ?? EMPTY_PLAYERS);

  const playerCount = Math.max(1, players.length);
  const mySeat = Math.max(0, players.findIndex((p) => p.id === me?.id));
  const dealing = status === 'DEALING';
  const reveal = status === 'REVEAL';

  const revealedHand = me ? round.hands?.[me.id] : undefined;
  const myCards = reveal ? revealedHand?.cards : round.myCards;
  const localHand = revealedHand ?? (myCards && myCards.length === 3 ? evaluateHand(myCards) : undefined);

  const flippedCount = flippedMask.filter(Boolean).length;
  const myAllFlipped = !!myCards && (reveal || (flippedMask[0] && flippedMask[1] && flippedMask[2]));

  const dealParticipants = round.flipped ? Object.entries(round.flipped) : [];
  const doneFlippers = dealParticipants.filter(([, m]) => m[0] && m[1] && m[2]).length;

  if (!me) return null;

  const delta = reveal ? round.result?.deltas[me.id] : undefined;
  const outcome = reveal ? round.result?.outcomes?.[me.id] : undefined;
  const isPotWinner = reveal && round.result?.potWinner === me.id;
  const won = outcome === 'WIN' || isPotWinner || (me.isCai && (delta ?? 0) > 0);
  const lost = outcome === 'LOSE' || (!won && revealedHand != null && round.result != null && (delta ?? 0) < 0);
  const cao = myAllFlipped && localHand ? isCaoHand(localHand) : false;

  // In 3D mode the bar lives in the top-center status dock so the 3D hand below
  // stays 100% unobstructed. Render a crisp single-row pill/bar in every state.
  if (mode3d) {
    if (!myCards) {
      return (
        <p className="pill rounded-full px-4 py-1.5 text-xs font-semibold text-pearl/75 tab:text-sm">
          {dealing
            ? `Đang chờ người chơi lật bài (${doneFlippers}/${dealParticipants.length})…`
            : 'Bạn không tham gia ván này'}
        </p>
      );
    }

    if (dealing && !myAllFlipped) {
      return (
        <div className="panel panel-gilt flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-1.5">
          {round.endsAt != null && <TimerRing endsAt={round.endsAt} total={DEALING_TIMEOUT_MS / 1000} />}
          <span className="whitespace-nowrap font-display text-xs font-semibold text-gold-light tab:text-sm">
            Lật bài trên tay 3D ({flippedCount}/3)
          </span>
          <Button className="whitespace-nowrap px-3.5 py-1.5 text-xs" onClick={onFlipAll}>
            Lật tất cả
          </Button>
        </div>
      );
    }

    if (myAllFlipped && localHand) {
      return (
        <div className="panel panel-gilt flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-xs tab:text-sm">
          <span className="inline-flex items-center gap-1 font-semibold text-pearl/70">
            <span>Bài của bạn</span>
            {me.isCai && (
              <span className="inline-flex items-center gap-0.5 text-gold">
                (cái <IconCrown size={11} />)
              </span>
            )}
            <span>:</span>
          </span>
          <span className={`font-display font-extrabold ${cao ? 'text-gold-light' : ''}`}>
            <GoldText>{handLabel(localHand)}</GoldText>
          </span>
          {dealing && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-gold-light/85">
              <span className="h-2 w-2 animate-pulse rounded-full bg-gold" />
              Chờ ({doneFlippers}/{dealParticipants.length})…
            </span>
          )}
          {reveal && round.result && (won || lost || (delta != null && delta !== 0)) && (
            <span className="font-bold">
              {won && (
                <span className="inline-flex items-center gap-1 text-jade">
                  {isPotWinner ? (
                    <>
                      <span>Ăn hũ</span>
                      <IconTrophy size={12} />
                    </>
                  ) : (
                    'Thắng'
                  )}
                </span>
              )}
              {lost && <span className="text-red-300">Thua</span>}
              {delta != null && delta !== 0 && (
                <span className={`ml-1.5 ${delta > 0 ? 'text-jade' : 'text-red-300'}`}>
                  {delta > 0 ? '+' : ''}
                  {formatChips(delta)}
                </span>
              )}
            </span>
          )}
        </div>
      );
    }

    return null;
  }

  return (
    <div className="hand-bar w-full">
      {!mode3d &&
        (myCards ? (
          <div className="hand-cards">
            {[0, 1, 2].map((i) => {
              const idx = i as 0 | 1 | 2;
              const cardOpen = reveal || (flippedMask[idx] ?? false);
              return (
                <button
                  key={`${round.roundNumber}-my-${i}`}
                  type="button"
                  onClick={() => dealing && !cardOpen && onFlipCard(idx)}
                  aria-label={cardOpen ? `Lá ${i + 1} đã lật` : `Lật lá bài ${i + 1}`}
                  className={`hand-card cw-lg border-0 bg-transparent p-0 text-left hand-card-ready ${
                    dealing && !cardOpen ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  style={{
                    ['--fan-rot' as string]: `${(i - 1) * 9}deg`,
                    ['--fan-y' as string]: `${Math.abs(i - 1) * 6}px`,
                    zIndex: i,
                  }}
                >
                  <TableCard
                    card={myCards[i]}
                    revealed={cardOpen}
                    size="lg"
                    flyIn
                    dealDelayMs={(i * playerCount + mySeat) * DEAL_STEP_MS}
                    flipDelayMs={0}
                    className={
                      reveal
                        ? cao
                          ? 'card-cao'
                          : won
                            ? 'card-glow'
                            : lost
                              ? 'card-dim'
                              : ''
                        : cao
                          ? 'card-cao'
                          : ''
                    }
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <p className="py-3 text-pearl/50">Bạn không tham gia ván này</p>
        ))}

      {mode3d && !myCards && (
        <p className="pill rounded-full px-4 py-1.5 text-sm text-pearl/65">
          {dealing
            ? `Đang chờ người chơi lật bài (${doneFlippers}/${dealParticipants.length})…`
            : 'Bạn không tham gia ván này'}
        </p>
      )}

      {!mode3d && dealing && myCards && !myAllFlipped && (
        <div className="panel panel-gilt flex items-center gap-3 px-4 py-2.5">
          {round.endsAt != null && <TimerRing endsAt={round.endsAt} total={DEALING_TIMEOUT_MS / 1000} />}
          <div className="flex flex-col items-center gap-1.5">
            <span className="font-display text-xs font-semibold text-gold-light">
              Nhấp từng lá để lật ({flippedCount}/3)
            </span>
            <Button className="px-4 py-1.5 text-xs" onClick={onFlipAll}>
              Lật tất cả
            </Button>
          </div>
        </div>
      )}

      {myCards && myAllFlipped && localHand && (
        <div className="hand-readout panel panel-gilt">
          <div className="hand-readout-k inline-flex items-center gap-1">
            <span>Bài của bạn</span>
            {me.isCai && (
              <span className="inline-flex items-center gap-0.5 text-gold">
                (cái <IconCrown size={11} />)
              </span>
            )}
          </div>
          <div className={`hand-readout-v ${cao ? 'cao' : ''}`}>
            <GoldText>{handLabel(localHand)}</GoldText>
          </div>
          {dealing && (
            <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-gold-light/85">
              <span className="h-2 w-2 animate-pulse rounded-full bg-gold" />
              Chờ người chơi khác lật bài ({doneFlippers}/{dealParticipants.length})…
            </div>
          )}
          {reveal && round.result && (won || lost || (delta != null && delta !== 0)) && (
            <div className="mt-1 text-sm font-bold">
              {won && (
                <span className="inline-flex items-center gap-1 text-jade">
                  {isPotWinner ? (
                    <>
                      <span>Bạn ăn hũ</span>
                      <IconTrophy size={13} />
                    </>
                  ) : (
                    'Bạn thắng'
                  )}
                </span>
              )}
              {lost && <span className="text-red-300">Bạn thua</span>}
              {delta != null && delta !== 0 && (
                <span className={`ml-2 ${delta > 0 ? 'text-jade' : 'text-red-300'}`}>
                  {delta > 0 ? '+' : ''}
                  {formatChips(delta)} chip
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
