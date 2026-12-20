import { useEffect, useState } from 'react';
import { CardBack } from '@/components/cards/CardBack';
import { usePrefs } from '@/utils/prefs';
import { ANIM } from '@/config/animation';
import { dealSpanMs } from './seatGeometry';

/**
 * Physical 3D card deck sitting on the felt.
 *
 * - In BETTING: plays a quick riffle-shuffle animation whenever a new round
 *   opens so the table feels alive before betting closes.
 * - In REVEAL: kicks/pulses top cards out for the exact duration of the deal
 *   cascade (`dealSpanMs(playerCount)`), acting as the visual launch origin
 *   that `TableCard` measures (`document.querySelector('.deck-shoe')`).
 */
export function DeckShoe({
  phase,
  roundNumber,
  playerCount,
}: {
  phase: 'BETTING' | 'DEALING' | 'REVEAL';
  roundNumber: number;
  playerCount: number;
}) {
  const back = usePrefs((s) => s.cardBack);
  const [shuffling, setShuffling] = useState(false);
  const [dealing, setDealing] = useState(false);

  useEffect(() => {
    if (phase !== 'BETTING') return;
    setShuffling(true);
    const t = setTimeout(() => setShuffling(false), ANIM.shuffleMs + 80);
    return () => clearTimeout(t);
  }, [phase, roundNumber]);

  useEffect(() => {
    if (phase !== 'DEALING') {
      setDealing(false);
      return;
    }
    setDealing(true);
    const t = setTimeout(() => setDealing(false), dealSpanMs(playerCount));
    return () => clearTimeout(t);
  }, [phase, roundNumber, playerCount]);

  return (
    <div
      className={`deck-shoe ${shuffling ? 'is-shuffling' : ''} ${dealing ? 'is-dealing' : ''}`}
      aria-hidden
    >
      {/* Grounded contact shadow on the felt */}
      <div className="deck-shadow" />

      {/* Lower thickness layers (gives physical 52-card block depth) */}
      <div className="deck-thickness" />

      {/* Left/right riffle halves visible during shuffle */}
      {shuffling && (
        <>
          <div className="deck-half deck-half-l">
            <CardBack design={back} />
          </div>
          <div className="deck-half deck-half-r">
            <CardBack design={back} />
          </div>
        </>
      )}

      {/* Main top card of the deck */}
      <div className="deck-top">
        <CardBack design={back} />
      </div>

      {/* Rapid ejecting ghost card pulsing out during the deal cascade */}
      {dealing && (
        <div className="deck-eject">
          <CardBack design={back} />
        </div>
      )}
    </div>
  );
}
