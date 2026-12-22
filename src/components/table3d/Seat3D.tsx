import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Avatar } from '@/components/Avatar';
import { IconCrown } from '@/components/Icons';
import { handLabel, isCaoHand } from '@/components/handLabel';
import { seatOutcome } from '@/components/table/outcome';
import { DEAL_STEP_MS } from '@/components/table/seatGeometry';
import type { CalloutMsg, PlayerView, RoomStatus, RoundView } from '@/features/room/types';
import type { CardBackDesign } from '@/utils/prefs';
import { Card3D } from './Card3D';
import {
  CharacterStandee2D,
  type CharacterMood,
  type CharacterSlamReaction,
} from './CharacterStandee2D';
import { PlaqueStack3D } from './PlaqueStack3D';
import { seat3DPose } from './geometry';

// ── Shared module-scope geometries & cached materials (zero churn at 16 players) ──
const DEALER_COIN_GEO = new THREE.CylinderGeometry(0.11, 0.11, 0.026, 20);
const DEALER_RIM_GEO = new THREE.TorusGeometry(0.105, 0.012, 8, 24);
const WAITING_RING_GEO = new THREE.RingGeometry(0.46, 0.51, 32);

const GOLD_MAT = new THREE.MeshStandardMaterial({
  color: '#f4d478',
  metalness: 0.85,
  roughness: 0.22,
  emissive: '#b57c18',
  emissiveIntensity: 0.25,
});
const DEALER_FACE_MAT = new THREE.MeshStandardMaterial({
  color: '#e8c262',
  metalness: 0.82,
  roughness: 0.2,
  emissive: '#8f6012',
  emissiveIntensity: 0.22,
});
const WAITING_RING_MAT = new THREE.MeshBasicMaterial({
  color: '#f5d77c',
  transparent: true,
  opacity: 0.58,
  side: THREE.DoubleSide,
  depthWrite: false,
});

/**
 * One 3D opponent seat around the salon table:
 * - Sculpted 1930s Shanghai persona character bust seated in an Art Deco armchair
 * - Diegetic 3D gold Dealer Button resting on the felt beside the Cái
 * - 3 real 3D cards dealt face-down in DEALING; each flips live across all devices
 * - Towering 3D ivory/onyx casino plaque stack (slides to winner in REVEAL)
 */
export function Seat3D({
  player,
  status,
  round,
  opponentIndex,
  opponentCount,
  seatIndex,
  seatCount,
  deckOrigin,
  cardBack,
  isLastFlipper = false,
  plaqueSlideTo = null,
  callout,
  slamReaction = null,
}: {
  player: PlayerView;
  status: RoomStatus;
  round?: RoundView;
  opponentIndex: number;
  opponentCount: number;
  seatIndex: number;
  seatCount: number;
  deckOrigin: [number, number, number];
  cardBack: CardBackDesign;
  isLastFlipper?: boolean;
  plaqueSlideTo?: [number, number, number] | null;
  callout?: CalloutMsg;
  slamReaction?: CharacterSlamReaction | null;
}) {
  const pose = seat3DPose(opponentIndex, opponentCount);
  const ringRef = useRef<THREE.Mesh>(null);
  const feltHopRef = useRef<THREE.Group>(null);
  const slamHopStartRef = useRef<number | null>(null);
  const lastSlamHopIdRef = useRef<number | null>(null);

  if (slamReaction && slamReaction.id !== lastSlamHopIdRef.current) {
    lastSlamHopIdRef.current = slamReaction.id;
    slamHopStartRef.current = performance.now() + 25 + (seatIndex % 3) * 14;
  }

  const betting = status === 'BETTING';
  const dealing = status === 'DEALING';
  const reveal = status === 'REVEAL';

  const hand = round?.hands?.[player.id];
  const bet = round?.bets[player.id] ?? 0;
  const hasBlindBet =
    betting && round?.modifier === 'BLIND_BETS' && !!round.betPlacedIds?.includes(player.id) && bet === 0;
  const dealtIn = !!(
    round &&
    (round.dealOrder?.includes(player.id) || round.flipped?.[player.id] || hand)
  );
  const inRound = !round
    ? player.connected
    : betting
      ? player.isCai || bet > 0 || hasBlindBet
      : dealtIn;

  const flipMask = reveal ? [true, true, true] : (round?.flipped?.[player.id] ?? [false, false, false]);
  const flippedCount = flipMask.filter(Boolean).length;

  const outcome = reveal && round && hand ? seatOutcome(player, round) : null;
  const cao = reveal && hand ? isCaoHand(hand) : false;

  let mood: CharacterMood = 'idle';
  if (reveal && outcome === 'win') mood = 'win';
  else if (reveal && outcome === 'lose') mood = 'lose';
  else if (dealing && dealtIn && flippedCount < 3) mood = 'peeking';
  else if (dealing && dealtIn && flippedCount === 3) mood = 'ready';
  else if (betting && inRound) mood = 'betting';

  useFrame(({ clock }) => {
    if (ringRef.current) {
      const pulse = 0.96 + Math.sin(clock.elapsedTime * 5) * 0.05;
      ringRef.current.scale.setScalar(pulse);
    }
    if (feltHopRef.current && slamHopStartRef.current !== null) {
      const ms = performance.now() - slamHopStartRef.current;
      if (ms < 0) {
        feltHopRef.current.position.y = 0;
      } else if (ms < 460) {
        // Two-bounce physical clatter hop when the table is slammed
        let hop = 0;
        if (ms < 250) {
          const p = ms / 250;
          hop = Math.sin(p * Math.PI) * 0.095;
        } else {
          const p = (ms - 250) / 210;
          hop = Math.sin(p * Math.PI) * 0.034;
        }
        feltHopRef.current.position.y = hop;
      } else {
        feltHopRef.current.position.y = 0;
        slamHopStartRef.current = null;
      }
    }
  });

  const rightX = Math.cos(pose.yaw);
  const rightZ = -Math.sin(pose.yaw);
  const dealerBtnX = pose.cardsPos[0] - rightX * 0.56 * pose.scale;
  const dealerBtnZ = pose.cardsPos[2] - rightZ * 0.56 * pose.scale;

  return (
    <group>
      {/* Diegetic waiting ring beneath last unflipped player's cards */}
      {dealing && dealtIn && isLastFlipper && flippedCount < 3 && (
        <mesh
          ref={ringRef}
          geometry={WAITING_RING_GEO}
          material={WAITING_RING_MAT}
          position={[pose.cardsPos[0], 0.004, pose.cardsPos[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={pose.scale}
          dispose={null}
        />
      )}

      {/* 3D Gold Dealer Button resting directly on the felt beside the Cái */}
      {player.isCai && (
        <group position={[dealerBtnX, 0.013, dealerBtnZ]} scale={pose.scale}>
          <mesh geometry={DEALER_COIN_GEO} material={DEALER_FACE_MAT} castShadow receiveShadow dispose={null} />
          <mesh geometry={DEALER_RIM_GEO} material={GOLD_MAT} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} dispose={null} />
        </group>
      )}

      {/* HD-2D Illustrated 1930s Shanghai Character Cutout seated in 3D armchair */}
      <group position={pose.seatPos} rotation={[0, pose.yaw, 0]} scale={pose.scale}>
        <CharacterStandee2D
          name={player.name}
          seatIndex={seatIndex}
          inRound={inRound}
          mood={mood}
          slamReaction={slamReaction}
        />

        {/* Crisp Vietnamese floating HUD badge nudged slightly inward so side seats stay unclipped at 1280px */}
        <Html position={[0, 1.06, 0.24]} center distanceFactor={5.1} zIndexRange={[15, 0]}>
          <div
            className={`pointer-events-none flex select-none flex-col items-center gap-1 transition-opacity ${
              inRound ? 'opacity-100' : 'opacity-50'
            }`}
          >
            {callout && (
              <div className="mb-1 whitespace-nowrap rounded-full border border-gold-light/80 bg-[#1c080a]/95 px-2.5 py-0.5 font-display text-[11px] font-bold text-gold-light shadow-soft">
                “{callout.text}”
              </div>
            )}
            <div
              className={`seat-info ${outcome === 'win' ? 'ring-2 ring-gold-light shadow-[0_0_18px_rgba(244,227,168,0.7)]' : ''}`}
              style={{ animation: 'none' }}
            >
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
            {hasBlindBet && (
              <div className="seat-pts">Đã cược · ???</div>
            )}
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
        </Html>
      </group>

      {/* Hopping felt props group: plaque stack & dealt 3D cards physically jump on Table Slam */}
      <group ref={feltHopRef}>
        {/* Towering 3D Casino Plaque Stack on the felt */}
        {bet > 0 && (
          <PlaqueStack3D
            position={pose.plaquePos}
            amount={bet}
            onyx={seatIndex % 2 === 1}
            scale={pose.scale}
            slideTo={plaqueSlideTo}
          />
        )}

        {/* 3 Dealt 3D Cards — each card flips individually in real time when its owner flips it */}
        {round &&
          dealtIn &&
          (dealing || reveal) &&
          [0, 1, 2].map((i) => {
            const card = reveal ? hand?.cards[i] : (round.revealedCards?.[player.id]?.[i] ?? undefined);
            const isOpen = reveal || Boolean(flipMask[i]);
            const spread = (i - 1) * 0.3 * pose.scale;
            const tx = pose.cardsPos[0] + rightX * spread;
            const tz = pose.cardsPos[2] + rightZ * spread;
            const ty = pose.cardsPos[1] + i * 0.003;
            return (
              <Card3D
                key={`${round.roundNumber}-${player.id}-${i}`}
                card={card}
                cardBack={cardBack}
                origin={deckOrigin}
                targetPos={[tx, ty, tz]}
                targetYaw={pose.yaw + (i - 1) * -0.14}
                dealDelayMs={(i * seatCount + seatIndex) * DEAL_STEP_MS}
                revealNow={isOpen}
                golden={cao}
                dim={outcome === 'lose'}
                scale={pose.scale * 0.92}
              />
            );
          })}
      </group>
    </group>
  );
}
