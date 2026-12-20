import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { PlayingCard, CARD_SIZE_CLASS, type CardSize } from './PlayingCard';
import { ANIM } from '@/config/animation';
import type { Card } from '@/features/cao';

/** Half of the flip (ms): face-down → edge-on, then edge-on → face-up.
    Kept in lockstep with the `.flip-half` transition via --anim-flip-half. */
const FLIP_HALF_MS = ANIM.flipHalfMs;

/**
 * A seat card that animates: it whips out face-down from the physical DeckShoe
 * on the felt ("chia bài"), snaps into its slot, then lifts and flips to reveal
 * its face at REVEAL ("lật bài") with a specular sheen sweep on landing.
 *
 * The flip is a midpoint face-swap: the card lifts and turns edge-on (rotateY
 * 90°), the single rendered face swaps from back to front, then it snaps back
 * flat with a light flash. Only ONE face is ever in the DOM — deliberately NOT
 * the classic coplanar two-face `preserve-3d` + `backface-visibility` flip,
 * which mis-renders on some GPU / display-scaling combos.
 *
 * Remount the component per round (via a round-keyed `key`) so the deal-in
 * cascade replays each new round.
 */
export function TableCard({
  card,
  revealed,
  size = 'sm',
  flyIn = false,
  dealDelayMs = 0,
  flipDelayMs = 0,
  className = '',
  style,
}: {
  card?: Card;
  revealed: boolean;
  size?: CardSize;
  flyIn?: boolean;
  dealDelayMs?: number;
  flipDelayMs?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'down' | 'edge' | 'up'>('down');
  const [sheen, setSheen] = useState(false);

  useEffect(() => {
    if (!revealed) {
      setStage('down');
      setSheen(false);
      return;
    }
    const t1 = setTimeout(() => setStage('edge'), flipDelayMs);
    const t2 = setTimeout(() => {
      setStage('up');
      setSheen(true);
    }, flipDelayMs + FLIP_HALF_MS);
    const t3 = setTimeout(() => setSheen(false), flipDelayMs + FLIP_HALF_MS + ANIM.sheenMs);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [revealed, flipDelayMs]);

  // Fly-in cards launch directly from the physical DeckShoe (falling back to
  // the felt centre if the shoe isn't mounted): measure this card's offset back
  // to the deck before first paint so the arced deal-fly keyframes know the
  // exact launch vector and whip-spin direction.
  useLayoutEffect(() => {
    if (!flyIn) return;
    const el = boxRef.current;
    const origin = document.querySelector('.deck-shoe') ?? document.querySelector('.felt-inner');
    if (!el || !origin) return;
    const f = origin.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const dx = f.left + f.width / 2 - (r.left + r.width / 2);
    const dy = f.top + f.height / 2 - (r.top + r.height / 2);
    const rot = Math.max(-34, Math.min(34, -dx * 0.09)) || -18;
    el.style.setProperty('--deal-dx', `${dx}px`);
    el.style.setProperty('--deal-dy', `${dy}px`);
    el.style.setProperty('--deal-rot', `${rot.toFixed(1)}deg`);
  }, [flyIn]);

  return (
    <div
      ref={boxRef}
      className={`card3d cardbox ${flyIn ? 'deal-fly' : 'deal-in'} relative ${CARD_SIZE_CLASS[size]} ${className}`}
      style={{ animationDelay: `${dealDelayMs}ms`, ...style }}
    >
      <div
        className={`flip-half absolute inset-0 ${stage === 'edge' ? 'edge' : ''} ${sheen ? 'just-flipped' : ''}`}
      >
        <PlayingCard card={card} faceDown={stage !== 'up'} size={size} />
        {sheen && <span className="card-sheen" aria-hidden />}
      </div>
    </div>
  );
}
