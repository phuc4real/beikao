import { TableCard } from '@/components/TableCard';
import { Avatar } from '@/components/Avatar';
import { IconCrown } from '@/components/Icons';
import { handLabel, isCaoHand } from '@/components/handLabel';
import { seatOutcome } from './outcome';
import { DEAL_STEP_MS } from './seatGeometry';
import { formatChips } from '@/utils/money';
import { avatarColor } from '@/utils/colors';
import type { CalloutMsg, PlayerView, RoomStatus, RoundView } from '@/features/room/types';

/**
 * A player's stake rendered as a 3D stack of rectangular Macau/Hong Kong casino
 * plaques (inspired by *The Poker Saint*'s iconic towering white & black plaque
 * stacks). Stack height grows with the bet amount; keying on `amount` replays a
 * crisp landing thump whenever the stake increases.
 */
export function BetPot({ amount, colorIdx, big = false }: { amount: number; colorIdx: number; big?: boolean }) {
  const count = Math.max(2, Math.min(big ? 8 : 6, Math.round(Math.log10(Math.max(10, amount)) * 1.9)));
  const isOnyx = colorIdx % 2 === 1;
  const accent = avatarColor(colorIdx);

  return (
    <div key={amount} className={`seat-pot ${big ? 'seat-pot-lg' : ''}`}>
      <div className="plaque-stack" style={{ height: `${10 + count * 3.5}px` }} aria-hidden>
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={`plaque-brick ${isOnyx ? 'onyx' : 'ivory'}`}
            style={{
              bottom: `${i * 3.5}px`,
              zIndex: i,
              borderColor: i === count - 1 ? accent : undefined,
            }}
          />
        ))}
      </div>
      <span className="seat-pot-amt">{formatChips(amount)}</span>
    </div>
  );
}

/**
 * One opponent seat on the 2D salon table arc: fanned card trio synced card-by-card
 * during DEALING, towering plaque stack, and final points badge at REVEAL.
 */
export function Seat({
  player,
  status,
  round,
  seatIndex,
  seatCount,
  x,
  y,
  callout,
}: {
  player: PlayerView;
  status: RoomStatus;
  /** The active round — absent in LOBBY, which switches the seat to lobby mode. */
  round?: RoundView;
  /** Index in room.players — keeps avatar colour + deal stagger stable. */
  seatIndex: number;
  seatCount: number;
  x: number;
  y: number;
  callout?: CalloutMsg;
}) {
  const betting = status === 'BETTING';
  const dealing = status === 'DEALING';
  const reveal = status === 'REVEAL';

  const hand = round?.hands?.[player.id];
  const bet = round?.bets[player.id];
  const hasBlindBet =
    betting && round?.modifier === 'BLIND_BETS' && !!round.betPlacedIds?.includes(player.id) && !bet;
  const dealtIn = !!(round && (round.dealOrder?.includes(player.id) || round.flipped?.[player.id] || hand));
  const inRound = !round
    ? player.connected
    : betting
      ? player.isCai || (bet ?? 0) > 0 || hasBlindBet
      : dealtIn;

  const flipMask = reveal ? [true, true, true] : (round?.flipped?.[player.id] ?? [false, false, false]);
  const flippedCount = flipMask.filter(Boolean).length;

  const outcome = reveal && round && hand ? seatOutcome(player, round) : null;
  const cao = reveal && hand ? isCaoHand(hand) : false;
  const cardCls = cao ? 'card-cao' : outcome === 'win' ? 'card-glow' : outcome === 'lose' ? 'card-dim' : '';

  return (
    <div
      className={`seat ${outcome === 'win' ? 'seat-win' : ''} ${outcome === 'lose' ? 'seat-lose' : ''} ${
        inRound ? '' : 'seat-out'
      }`}
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      {round && dealtIn && (dealing || reveal) ? (
        <div className="seat-cards">
          {[0, 1, 2].map((i) => {
            const card = reveal ? hand?.cards[i] : (round.revealedCards?.[player.id]?.[i] ?? undefined);
            const isOpen = reveal || Boolean(flipMask[i]);
            return (
              <div
                key={`${round.roundNumber}-${i}`}
                className="seat-card cw-sm"
                style={{ transform: `rotate(${(i - 1) * 9}deg) translateY(${Math.abs(i - 1) * 2}px)`, zIndex: i }}
              >
                <TableCard
                  card={card}
                  revealed={isOpen && !!card}
                  size="sm"
                  flyIn
                  dealDelayMs={(i * seatCount + seatIndex) * DEAL_STEP_MS}
                  flipDelayMs={0}
                  className={cardCls}
                />
              </div>
            );
          })}
        </div>
      ) : (
        round &&
        betting &&
        inRound && (
          <div className="seat-slots" aria-hidden>
            <span className="seat-slot" />
            <span className="seat-slot" />
            <span className="seat-slot" />
          </div>
        )
      )}

      {callout && (
        <div className="mb-1 whitespace-nowrap rounded-full border border-gold-light/80 bg-[#1c080a]/95 px-2.5 py-0.5 font-display text-[11px] font-bold text-gold-light shadow-soft">
          “{callout.text}”
        </div>
      )}

      <div className="seat-info">
        <Avatar name={player.name} idx={seatIndex} isCai={player.isCai} />
        <div className="seat-meta">
          <div className="seat-name flex items-center gap-1.5">
            <span className="min-w-0 truncate">{player.name}</span>
            {player.isBot && (
              <span className="shrink-0 rounded-[2px] border border-gold/55 bg-gold/20 px-1.5 py-[1px] text-[9px] font-extrabold uppercase leading-tight tracking-wider text-gold-light">
                BOT
              </span>
            )}
          </div>
          {!round &&
            (!player.connected ? (
              <div className="seat-badge wait">mất kết nối</div>
            ) : player.isCai ? (
              <div className="seat-badge cai inline-flex items-center gap-1">
                <span>cái</span>
                <IconCrown size={11} />
              </div>
            ) : player.ready ? (
              <div className="seat-badge ready">✓ sẵn sàng</div>
            ) : (
              <div className="seat-badge wait">chưa sẵn sàng</div>
            ))}
        </div>
      </div>

      {(bet ?? 0) > 0 && <BetPot amount={bet!} colorIdx={seatIndex} />}
      {hasBlindBet && <div className="seat-pts">Đã cược · ???</div>}

      {dealing && dealtIn && (
        <div className={`seat-pts ${flippedCount === 3 ? 'win' : ''}`}>
          {flippedCount === 3 ? '✓ Đã lật 3/3' : `Đang lật ${flippedCount}/3`}
        </div>
      )}

      {reveal && hand && (
        <div className={`seat-pts ${cao ? 'cao' : ''} ${outcome === 'win' ? 'win' : ''}`}>
          {handLabel(hand)}
        </div>
      )}
    </div>
  );
}
