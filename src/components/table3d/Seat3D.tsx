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
import { PlaqueStack3D } from './PlaqueStack3D';
import { seat3DPose, tuxedoColor } from './geometry';

// ── Shared module-scope geometries & cached materials (zero churn at 16 players) ──
const CHAIR_BACK_GEO = new THREE.BoxGeometry(0.64, 1.32, 0.08);
const CHAIR_TRIM_GEO = new THREE.BoxGeometry(0.66, 0.06, 0.095);
const TORSO_GEO = new THREE.CylinderGeometry(0.28, 0.34, 0.62, 16);
const SHOULDER_GEO = new THREE.CapsuleGeometry(0.115, 0.16, 6, 10);
const LAPEL_GEO = new THREE.BoxGeometry(0.085, 0.42, 0.03);
const SHIRT_GEO = new THREE.BoxGeometry(0.19, 0.44, 0.02);
const NECK_GEO = new THREE.CylinderGeometry(0.075, 0.09, 0.14, 10);
const BOWTIE_GEO = new THREE.BoxGeometry(0.13, 0.048, 0.025);
const TIE_GEO = new THREE.BoxGeometry(0.045, 0.28, 0.02);
const HEAD_GEO = new THREE.SphereGeometry(0.192, 16, 16);
const HAIR_GEO = new THREE.SphereGeometry(0.198, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
const FEDORA_BRIM_GEO = new THREE.CylinderGeometry(0.3, 0.31, 0.02, 20);
const FEDORA_CROWN_GEO = new THREE.CylinderGeometry(0.165, 0.19, 0.15, 16);
const FEDORA_BAND_GEO = new THREE.CylinderGeometry(0.188, 0.192, 0.032, 16);
const GLASSES_RING_GEO = new THREE.TorusGeometry(0.046, 0.008, 8, 16);
const GLASSES_BRIDGE_GEO = new THREE.BoxGeometry(0.045, 0.01, 0.01);
const ROSE_GEO = new THREE.SphereGeometry(0.03, 10, 10);
const POCKET_SQ_GEO = new THREE.BoxGeometry(0.068, 0.036, 0.015);
const DEALER_COIN_GEO = new THREE.CylinderGeometry(0.11, 0.11, 0.026, 20);
const DEALER_RIM_GEO = new THREE.TorusGeometry(0.105, 0.012, 8, 24);
const WAITING_RING_GEO = new THREE.RingGeometry(0.46, 0.51, 32);

const CHAIR_MAT = new THREE.MeshStandardMaterial({ color: '#34120c', roughness: 0.58 });
const GOLD_MAT = new THREE.MeshStandardMaterial({
  color: '#f4d478',
  metalness: 0.85,
  roughness: 0.22,
  emissive: '#b57c18',
  emissiveIntensity: 0.25,
});
const SHIRT_MAT = new THREE.MeshStandardMaterial({ color: '#f6f1e4', roughness: 0.45 });
const SKIN_MAT = new THREE.MeshStandardMaterial({ color: '#e0b28e', roughness: 0.56 });
const HAIR_MAT = new THREE.MeshStandardMaterial({ color: '#1b1310', roughness: 0.46 });
const BOWTIE_MAT = new THREE.MeshStandardMaterial({ color: '#140c0d', roughness: 0.48 });
const TIE_MAT = new THREE.MeshStandardMaterial({ color: '#7e151f', roughness: 0.5 });
const HAT_MAT = new THREE.MeshStandardMaterial({ color: '#1f1b1d', roughness: 0.65 });
const ROSE_MAT = new THREE.MeshStandardMaterial({ color: '#b81d2a', roughness: 0.55 });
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

const tuxMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getTuxMaterial(color: string, faded: boolean): THREE.MeshStandardMaterial {
  const key = `${color}-${faded ? 'f' : 's'}`;
  const existing = tuxMatCache.get(key);
  if (existing) return existing;
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.68,
    opacity: faded ? 0.45 : 1,
    transparent: faded,
  });
  tuxMatCache.set(key, mat);
  return mat;
}

/**
 * One 3D opponent seat around the salon table:
 * - Rounded 1930s tuxedo character bust with per-seat accessories & body language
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
}) {
  const pose = seat3DPose(opponentIndex, opponentCount);
  const bustRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const leanRef = useRef(0);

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

  // Expressive body language by round phase (Liar's Bar feel)
  useFrame(({ clock }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    const t = clock.elapsedTime + seatIndex * 1.3;

    let targetLean = 0;
    if (betting && inRound) targetLean = 0.08;
    else if (dealing && dealtIn && flippedCount < 3) targetLean = 0.14;
    else if (dealing && dealtIn && flippedCount === 3) targetLean = -0.07;
    else if (reveal && outcome === 'lose') targetLean = 0.22;
    else if (reveal && outcome === 'win') targetLean = -0.05;

    leanRef.current = THREE.MathUtils.lerp(leanRef.current, targetLean, Math.min(1, dt * 5));

    if (bustRef.current) {
      bustRef.current.position.y = Math.sin(t * 1.4) * 0.011 + (outcome === 'win' ? Math.abs(Math.sin(t * 5.2)) * 0.032 : 0);
      bustRef.current.rotation.x = leanRef.current;
    }
    if (headRef.current) {
      if (outcome === 'win') {
        headRef.current.rotation.x = Math.sin(t * 6.5) * 0.09;
      } else if (outcome === 'lose') {
        headRef.current.rotation.x = 0.16;
      } else if (dealing && dealtIn && flippedCount < 3) {
        headRef.current.rotation.x = 0.12 + Math.sin(t * 1.8) * 0.025;
      } else {
        headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, 0, Math.min(1, dt * 6));
      }
    }
    if (ringRef.current) {
      const pulse = 0.96 + Math.sin(clock.elapsedTime * 5) * 0.05;
      ringRef.current.scale.setScalar(pulse);
    }
  });

  const suitColor = tuxedoColor(seatIndex);
  const suitMat = getTuxMaterial(suitColor, !inRound);
  const accVariant = Math.abs(seatIndex) % 4;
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

      {/* Rounded 1930s Tuxedo Character Bust seated behind the table rail */}
      <group position={pose.seatPos} rotation={[0, pose.yaw, 0]} scale={pose.scale}>
        {/* High-back mahogany salon chair with brass top rail */}
        <mesh geometry={CHAIR_BACK_GEO} material={CHAIR_MAT} position={[0, -0.34, -0.27]} castShadow dispose={null} />
        <mesh geometry={CHAIR_TRIM_GEO} material={GOLD_MAT} position={[0, 0.32, -0.27]} dispose={null} />

        <group ref={bustRef}>
          {/* Tapered torso & rounded shoulders */}
          <mesh geometry={TORSO_GEO} material={suitMat} position={[0, 0.08, 0]} castShadow dispose={null} />
          <mesh geometry={SHOULDER_GEO} material={suitMat} position={[-0.27, 0.24, 0]} rotation={[0, 0, Math.PI / 2]} castShadow dispose={null} />
          <mesh geometry={SHOULDER_GEO} material={suitMat} position={[0.27, 0.24, 0]} rotation={[0, 0, Math.PI / 2]} castShadow dispose={null} />

          {/* White pleated shirt + V lapels */}
          <mesh geometry={SHIRT_GEO} material={SHIRT_MAT} position={[0, 0.14, 0.23]} dispose={null} />
          <mesh geometry={LAPEL_GEO} material={suitMat} position={[-0.1, 0.15, 0.242]} rotation={[0, 0, -0.22]} dispose={null} />
          <mesh geometry={LAPEL_GEO} material={suitMat} position={[0.1, 0.15, 0.242]} rotation={[0, 0, 0.22]} dispose={null} />

          {/* Bow tie (even seats) or crimson silk tie (odd seats) */}
          {seatIndex % 2 === 0 ? (
            <mesh geometry={BOWTIE_GEO} material={BOWTIE_MAT} position={[0, 0.33, 0.248]} dispose={null} />
          ) : (
            <mesh geometry={TIE_GEO} material={TIE_MAT} position={[0, 0.21, 0.248]} dispose={null} />
          )}

          {/* Lapel rose (variant 2) or white pocket square (variant 3) */}
          {accVariant === 2 && (
            <mesh geometry={ROSE_GEO} material={ROSE_MAT} position={[-0.14, 0.24, 0.262]} dispose={null} />
          )}
          {accVariant === 3 && (
            <mesh geometry={POCKET_SQ_GEO} material={SHIRT_MAT} position={[0.17, 0.18, 0.248]} rotation={[0, 0, -0.15]} dispose={null} />
          )}

          {/* Neck connecting torso to head */}
          <mesh geometry={NECK_GEO} material={SKIN_MAT} position={[0, 0.42, 0.02]} dispose={null} />

          {/* Animated head + hair + seat accessories */}
          <group ref={headRef} position={[0, 0.62, 0.02]}>
            <mesh geometry={HEAD_GEO} material={SKIN_MAT} castShadow dispose={null} />
            <mesh geometry={HAIR_GEO} material={HAIR_MAT} position={[0, 0.07, -0.03]} dispose={null} />

            {/* Variant 0: 1930s Fedora with gold ribbon */}
            {accVariant === 0 && (
              <group position={[0, 0.14, -0.01]} rotation={[-0.08, 0, 0.04]}>
                <mesh geometry={FEDORA_BRIM_GEO} material={HAT_MAT} dispose={null} />
                <mesh geometry={FEDORA_CROWN_GEO} material={HAT_MAT} position={[0, 0.075, 0]} dispose={null} />
                <mesh geometry={FEDORA_BAND_GEO} material={GOLD_MAT} position={[0, 0.025, 0]} dispose={null} />
              </group>
            )}

            {/* Variant 1: Round gold-rimmed spectacles */}
            {accVariant === 1 && (
              <group position={[0, 0.02, 0.185]}>
                <mesh geometry={GLASSES_RING_GEO} material={GOLD_MAT} position={[-0.068, 0, 0]} dispose={null} />
                <mesh geometry={GLASSES_RING_GEO} material={GOLD_MAT} position={[0.068, 0, 0]} dispose={null} />
                <mesh geometry={GLASSES_BRIDGE_GEO} material={GOLD_MAT} dispose={null} />
              </group>
            )}
          </group>
        </group>

        {/* Crisp Vietnamese floating HUD badge above the opponent's head */}
        <Html position={[0, 0.98, 0]} center distanceFactor={6.0} zIndexRange={[15, 0]}>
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
  );
}
