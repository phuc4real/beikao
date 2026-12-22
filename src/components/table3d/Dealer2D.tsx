import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { ANIM } from '@/config/animation';
import type { SalonDrama } from '@/components/Stage';
import type { RoomStatus } from '@/features/room/types';
import { getCachedMaterial } from './characterAssets';
import { getDealer2DSpriteTexture, type DealerPose } from './dealerArt2D';

// Single shared transparent quad matching 512×840 aspect ratio (standing croupier)
const DEALER_W = 0.96;
const DEALER_H = 1.575;
const DEALER_GEO = new THREE.PlaneGeometry(DEALER_W, DEALER_H);
// Pivot near waist so leaning/dealing pivots naturally while her lower skirt extends
// down to y = -0.36 behind the mahogany table rail (zero floating on orbit!)
DEALER_GEO.translate(0, DEALER_H / 2 - 0.36, 0);

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export interface Dealer2DProps {
  position: [number, number, number];
  yaw: number;
  scale?: number;
  status: RoomStatus;
  roundNumber: number;
  playerCount: number;
  drama: SalonDrama;
  dealTargets?: Array<[number, number, number]>;
  slamId?: number | null;
}

/**
 * Animated 2D Illustrated 1930s Shanghai Female Casino Dealer ("Nữ Dealer")
 * standing gracefully at the mahogany rail beside the DeckShoe:
 * - Only 1 WebGL draw call / 2 triangles (zero FPS overhead on integrated laptop GPUs)
 * - Synced dealing choreography: switches to card-flicking pose, pivots smoothly toward
 *   each target seat on every card dealt, and bounces gently while riffle-shuffling
 * - Reacts to Table Slams with a startled hop and celebrates big Cào wins
 */
export function Dealer2D({
  position,
  yaw,
  scale = 1,
  status,
  roundNumber,
  playerCount,
  drama,
  dealTargets = [],
  slamId = null,
}: Dealer2DProps) {
  const [dealingActive, setDealingActive] = useState(false);
  const [shocked, setShocked] = useState(false);

  const phaseStartRef = useRef<number>(performance.now());
  const slamStartRef = useRef<number | null>(null);
  const lastSlamIdRef = useRef<number | null>(null);

  const launchDuration = Math.max(220, 3 * Math.max(1, playerCount) * ANIM.dealStepMs);

  useEffect(() => {
    phaseStartRef.current = performance.now();
    if (status !== 'DEALING') {
      setDealingActive(false);
      return;
    }
    setDealingActive(true);
    // Return smoothly to poised idle right as the final dealt card finishes its flight
    const t = setTimeout(() => setDealingActive(false), launchDuration + ANIM.dealFlightMs * 0.55);
    return () => clearTimeout(t);
  }, [status, roundNumber, launchDuration]);

  useEffect(() => {
    if (slamId === null || slamId === lastSlamIdRef.current) return;
    lastSlamIdRef.current = slamId;
    slamStartRef.current = performance.now();
    setShocked(true);
    const t = setTimeout(() => setShocked(false), 740);
    return () => clearTimeout(t);
  }, [slamId]);

  const pose: DealerPose = shocked
    ? 'shocked'
    : dealingActive
      ? 'dealing'
      : status === 'BETTING'
        ? 'betting'
        : status === 'REVEAL' && drama !== 'none'
          ? 'celebrate'
          : 'idle';

  const spriteMat = useMemo(() => {
    const tex = getDealer2DSpriteTexture(pose);
    return getCachedMaterial(`dealer-2d-${pose}`, () =>
      new THREE.MeshStandardMaterial({
        map: tex ?? undefined,
        transparent: true,
        alphaTest: 0.12,
        roughness: 0.54,
        metalness: 0.04,
        emissive: pose === 'celebrate' ? '#4a3310' : '#2a180d',
        emissiveIntensity: pose === 'celebrate' ? 0.24 : 0.15,
        side: THREE.DoubleSide,
      }),
    );
  }, [pose]);

  const rootRef = useRef<THREE.Group>(null);
  const cutoutRef = useRef<THREE.Mesh>(null);
  const gazeYawRef = useRef(0);
  const leanRef = useRef(0);
  const rollRef = useRef(0);
  const offsetYRef = useRef(0);

  const worldPos = useMemo(() => new THREE.Vector3(), []);
  const worldQuat = useMemo(() => new THREE.Quaternion(), []);
  const parentEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    const t = clock.elapsedTime;
    const elapsed = performance.now() - phaseStartRef.current;

    let targetLean = 0.02;
    let extraYaw = 0;
    let targetRoll = Math.sin(t * 0.85 + 0.5) * 0.01;
    let targetExtraY = 0;

    if (status === 'BETTING' && elapsed < ANIM.shuffleMs) {
      // Smooth, relaxed shuffle sway synced with DeckShoe3D (no high-frequency jitter)
      const p = elapsed / ANIM.shuffleMs;
      const env = Math.sin(p * Math.PI);
      targetLean = 0.075 * env;
      targetRoll = Math.sin(p * Math.PI * 2) * 0.024 * env;
      targetExtraY = Math.sin(p * Math.PI * 2) * 0.01 * env;
    } else if (status === 'DEALING' && elapsed < launchDuration + 180) {
      // Silky-smooth continuous sweep synced to the exact 3-pass card launch window:
      // smooth ease-in/ease-out envelope + fluid shoulder glide across seats (zero 15Hz jitter!)
      const rampIn = Math.min(1, elapsed / 110);
      const rampOut = Math.max(0, Math.min(1, (launchDuration + 180 - elapsed) / 180));
      const env = rampIn * rampIn * (3 - 2 * rampIn) * (rampOut * rampOut * (3 - 2 * rampOut));

      // 3 smooth rhythmic passes matching the 3 cards dealt per seat
      const passMs = Math.max(240, Math.max(1, playerCount) * ANIM.dealStepMs);
      const passPhase = (elapsed / passMs) * Math.PI * 2;
      const smoothSweep = Math.sin(passPhase - Math.PI * 0.35);

      // Blend subtly toward the average dealing arc without snapping per 55ms card
      let centerTargetYaw = 0;
      if (dealTargets.length > 0) {
        const clampedStep = Math.min(
          dealTargets.length * 3 - 1,
          Math.floor(elapsed / Math.max(ANIM.dealStepMs, 55)),
        );
        const target = dealTargets[clampedStep % dealTargets.length]!;
        const toTargetYaw = Math.atan2(target[0] - position[0], target[2] - position[2]);
        centerTargetYaw = THREE.MathUtils.clamp(wrapAngle(toTargetYaw - yaw) * 0.22, -0.2, 0.2);
      }

      extraYaw = (centerTargetYaw + smoothSweep * 0.14) * env;
      targetLean = 0.02 + (0.095 + Math.sin(passPhase) * 0.022) * env;
      targetRoll = (-0.028 - smoothSweep * 0.024) * env;
      targetExtraY = (0.012 + Math.sin(passPhase) * 0.008) * env;
    } else if (status === 'BETTING') {
      targetLean = 0.045;
    } else if (status === 'REVEAL' && drama !== 'none') {
      targetLean = -0.025;
      targetRoll = Math.sin(t * 4.2) * 0.03;
      targetExtraY = Math.abs(Math.sin(t * 4.2)) * 0.032;
    }

    // Frame-rate-independent smooth exponential damping (guarantees zero stutter)
    const smoothFast = 1 - Math.exp(-dt * 7.5);
    const smoothMed = 1 - Math.exp(-dt * 5.5);

    if (rootRef.current) {
      rootRef.current.getWorldPosition(worldPos);
      rootRef.current.getWorldQuaternion(worldQuat);
      parentEuler.setFromQuaternion(worldQuat, 'YXZ');
      const toCamYaw = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z);
      const rel = wrapAngle(toCamYaw - parentEuler.y);
      const targetGaze = THREE.MathUtils.clamp(rel * 0.68 + extraYaw, -0.78, 0.78);
      gazeYawRef.current = THREE.MathUtils.lerp(gazeYawRef.current, targetGaze, smoothMed);
    }

    leanRef.current = THREE.MathUtils.lerp(leanRef.current, targetLean, smoothFast);
    rollRef.current = THREE.MathUtils.lerp(rollRef.current, targetRoll, smoothFast);
    offsetYRef.current = THREE.MathUtils.lerp(offsetYRef.current, targetExtraY, smoothFast);

    // Table slam startled hop reaction
    let slamY = 0;
    let slamLean = 0;
    let slamRoll = 0;
    if (slamStartRef.current !== null) {
      const ms = performance.now() - slamStartRef.current;
      if (ms >= 0 && ms < 680) {
        const s = ms / 1000;
        const env = Math.exp(-s * 5.2);
        slamY = Math.sin(Math.min(1, ms / 210) * Math.PI) * 0.1 * env;
        slamLean = -0.14 * env;
        slamRoll = Math.sin(s * 34) * 0.055 * env;
      } else if (ms >= 680) {
        slamStartRef.current = null;
      }
    }

    if (cutoutRef.current) {
      const breathe = Math.sin(t * 1.5 + 0.7) * 0.007;
      cutoutRef.current.position.y = breathe + offsetYRef.current + slamY;
      cutoutRef.current.rotation.set(
        leanRef.current + slamLean,
        gazeYawRef.current,
        rollRef.current + slamRoll,
      );
      cutoutRef.current.scale.set(1 - breathe * 0.6, 1 + breathe * 1.0, 1);
    }
  });

  const statusWhisper = dealingActive
    ? 'Đang chia bài'
    : status === 'BETTING'
      ? 'Mời đặt cược'
      : null;

  return (
    <group ref={rootRef} position={position} rotation={[0, yaw, 0]} scale={scale}>
      <mesh ref={cutoutRef} geometry={DEALER_GEO} material={spriteMat} dispose={null} />

      {/* Compact non-intrusive gold croupier badge (distinct from player nameplates) */}
      <Html position={[0, 1.27, 0]} center distanceFactor={6.2} zIndexRange={[8, 0]}>
        <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
          <div className="whitespace-nowrap rounded-full border border-gold/45 bg-[#0a231b]/90 px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-[0.16em] text-gold-bright shadow-[0_4px_14px_rgba(0,0,0,0.55)]">
            ✦ Dealer
          </div>
          {statusWhisper && (
            <div className="whitespace-nowrap rounded-full border border-gold/25 bg-[#120708]/85 px-2 py-0.5 text-[10px] font-medium tracking-wide text-pearl/90">
              {statusWhisper}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}
