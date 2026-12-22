import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { GoldText } from '@/components/ui';
import { isCaoHand } from '@/components/handLabel';
import { seatOutcome } from '@/components/table/outcome';
import type { SalonDrama } from '@/components/Stage';
import { ANIM } from '@/config/animation';
import { formatChips } from '@/utils/money';
import type { CardBackDesign } from '@/utils/prefs';
import type { CalloutMsg, PlayerView, RoomState, RoomStatus, RoundView } from '@/features/room/types';
import { SalonRoom3D } from './SalonRoom3D';
import { CardTable3D } from './CardTable3D';
import { DeckShoe3D } from './DeckShoe3D';
import { Dealer2D } from './Dealer2D';
import { PlaqueStack3D } from './PlaqueStack3D';
import { Seat3D } from './Seat3D';
import { PlayerHand3D } from './PlayerHand3D';
import { SweepingCards3D, type SweepCardSpec } from './SweepingCards3D';
import { TableSlamFx3D, type TableSlam3DEvent } from './TableSlamFx3D';
import { dealer3DPose, seat3DPose } from './geometry';

const DEFAULT_CAM_POS = new THREE.Vector3(0, 1.94, 3.72);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0.32, -0.32);
const BETTING_CAM_POS = new THREE.Vector3(0, 2.08, 3.82);
const BETTING_CAM_TARGET = new THREE.Vector3(0, 0.22, -0.22);
const DEALING_CAM_POS = new THREE.Vector3(0, 1.9, 3.62);
const DEALING_CAM_TARGET = new THREE.Vector3(0, 0.32, -0.34);

const MY_PLAQUE_POS: [number, number, number] = [0.92, 0, 0.86];

export interface ShakeEvent {
  id: number;
  intensity: number;
  isSlam?: boolean;
}

export interface SlamTrigger {
  id: number;
  playerId: string;
  name: string;
}

export interface TableScene3DProps {
  room: RoomState;
  me: PlayerView | undefined;
  myBet: number | undefined;
  cardBack: CardBackDesign;
  drama: SalonDrama;
  canStart: boolean;
  readyCons: number;
  connectedCount: number;
  flippedMask: [boolean, boolean, boolean];
  onFlipCard: (cardIndex: 0 | 1 | 2) => void;
  onCardHover?: (cardIndex: number) => void;
  resetCamToken: number;
  shakeEvent?: ShakeEvent | null;
  slamEvent?: SlamTrigger | null;
  callouts?: Record<string, CalloutMsg>;
  onWebGLFallback?: () => void;
}

/**
 * Real-time 3D 1930s Grand Gambling Salon & Card Table (React Three Fiber v8 + Three.js).
 * Wrapped in a WebGL ErrorBoundary so unsupported GPUs / headless browsers fall
 * back gracefully to the 2.5D table without crashing the room.
 */
export function TableScene3D(props: TableScene3DProps) {
  return (
    <SceneErrorBoundary onError={props.onWebGLFallback}>
      <div
        className="table-3d-host"
        aria-label="Bàn bài 3D"
        onContextMenu={(e) => e.preventDefault()}
      >
        <Canvas
          shadows
          dpr={[1, 1.25]}
          camera={{ position: [DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z], fov: 48, near: 0.1, far: 40 }}
          gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}
        >
          <color attach="background" args={['#140506']} />
          <fog attach="fog" args={['#1c0809', 8.2, 19.5]} />
          <AdaptiveDpr3D />
          <SceneContent {...props} />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}

function SceneContent({
  room,
  me,
  myBet,
  cardBack,
  drama,
  canStart,
  readyCons,
  connectedCount,
  flippedMask,
  onFlipCard,
  onCardHover,
  resetCamToken,
  shakeEvent = null,
  slamEvent = null,
  callouts = {},
}: TableScene3DProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const setOrbitEnabled = useCallback((enabled: boolean) => {
    if (controlsRef.current) controlsRef.current.enabled = enabled;
  }, []);

  const round = room.round;
  const lobby = room.status === 'LOBBY' || !round;
  const betting = room.status === 'BETTING';
  const dealing = room.status === 'DEALING';
  const reveal = room.status === 'REVEAL';
  const isRua = room.config.mode === 'CAO_RUA';

  const opponents = useMemo(
    () => room.players.filter((p) => p.id !== me?.id),
    [room.players, me?.id],
  );
  const mySeatIndex = me ? Math.max(0, room.players.findIndex((p) => p.id === me.id)) : 0;
  const myHand = me && round?.hands ? round.hands[me.id] : undefined;
  const myCards = reveal ? myHand?.cards : round?.myCards;
  const myOutcome = me && round && reveal ? seatOutcome(me, round) : null;
  const myCao = myHand ? isCaoHand(myHand) : false;

  const dealParticipants = round?.flipped ? Object.entries(round.flipped) : [];
  const doneFlippers = dealParticipants.filter(([, m]) => m[0] && m[1] && m[2]).length;
  const remainingFlippers = dealParticipants.length - doneFlippers;

  // Standing female croupier station & matching felt DeckShoe coordinates (zero seat overlap!)
  const dealerPose = useMemo(
    () => dealer3DPose(opponents.length, isRua && !lobby),
    [opponents.length, isRua, lobby],
  );
  const deckPos = dealerPose.deckPos;
  const ruaPotTotal =
    isRua && round ? Object.values(round.bets).reduce((a, v) => a + v, 0) : 0;

  // Compute seat positions by playerId for directed dealing, plaque slides & winner spotlight
  const seatPoseById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof seat3DPose>>();
    opponents.forEach((p, i) => {
      map.set(p.id, seat3DPose(i, opponents.length));
    });
    return map;
  }, [opponents]);

  const dealTargets = useMemo<Array<[number, number, number]>>(() => {
    const order = round?.dealOrder;
    if (!order || order.length === 0) return [];
    return order.map((pid) => {
      if (pid === me?.id) return [0, 0.2, 1.35];
      const pose = seatPoseById.get(pid);
      return pose ? pose.cardsPos : [0, 0, -0.95];
    });
  }, [round?.dealOrder, me?.id, seatPoseById]);

  // Plaque slide destinations at REVEAL
  const caiPlaquePos: [number, number, number] = useMemo(() => {
    const cai = room.players.find((p) => p.isCai);
    if (!cai) return [0, 0, -0.86];
    if (cai.id === me?.id) return MY_PLAQUE_POS;
    return seatPoseById.get(cai.id)?.plaquePos ?? [0, 0, -0.86];
  }, [room.players, me?.id, seatPoseById]);

  const ruaWinnerPos: [number, number, number] | null = useMemo(() => {
    if (!isRua || !reveal || !round?.result?.potWinner) return null;
    const wid = round.result.potWinner;
    if (wid === me?.id) return MY_PLAQUE_POS;
    return seatPoseById.get(wid)?.plaquePos ?? null;
  }, [isRua, reveal, round?.result?.potWinner, me?.id, seatPoseById]);

  // Winner focus coordinate for dynamic camera director & golden spotlight
  const winnerFocus = useMemo<[number, number, number] | null>(() => {
    if (!reveal || !round?.result || drama === 'none') return null;
    let targetId: string | null = round.result.potWinner ?? null;
    if (!targetId && round.hands) {
      const baTienIds = Object.entries(round.hands)
        .filter(([, h]) => h.baTien)
        .map(([id]) => id);
      if (baTienIds.length > 0) targetId = baTienIds[0]!;
      else {
        const caoIds = Object.entries(round.hands)
          .filter(([, h]) => h.score === 9)
          .map(([id]) => id);
        if (caoIds.length > 0) targetId = caoIds[0]!;
      }
    }
    if (!targetId && me && myOutcome === 'win') targetId = me.id;
    if (!targetId) return null;
    if (targetId === me?.id) return [0, 0.3, 0.9];
    const pose = seatPoseById.get(targetId);
    return pose ? [pose.seatPos[0], 0.4, pose.seatPos[2]] : null;
  }, [reveal, round?.result, round?.hands, drama, me, myOutcome, seatPoseById]);

  // Compute exact 3D felt impact coordinate for the active Table Slam
  const slam3D = useMemo<TableSlam3DEvent | null>(() => {
    if (!slamEvent) return null;
    if (slamEvent.playerId === me?.id) {
      return { id: slamEvent.id, origin: [0, 0.02, 1.18], slammerId: slamEvent.playerId };
    }
    const pose = seatPoseById.get(slamEvent.playerId);
    if (pose) {
      return {
        id: slamEvent.id,
        origin: [
          THREE.MathUtils.lerp(pose.cardsPos[0], pose.seatPos[0], 0.35),
          0.02,
          THREE.MathUtils.lerp(pose.cardsPos[2], pose.seatPos[2], 0.35),
        ],
        slammerId: slamEvent.playerId,
      };
    }
    return { id: slamEvent.id, origin: [0, 0.02, 0], slammerId: slamEvent.playerId };
  }, [slamEvent, me?.id, seatPoseById]);

  const tableImpactRef = useRef<THREE.Group>(null);
  const centerHopRef = useRef<THREE.Group>(null);
  const slamPhysStartRef = useRef<number | null>(null);
  const lastSlamPhysIdRef = useRef<number | null>(null);
  const slamImpactDirRef = useRef<[number, number]>([0, 1]);

  useEffect(() => {
    if (slam3D && slam3D.id !== lastSlamPhysIdRef.current) {
      lastSlamPhysIdRef.current = slam3D.id;
      slamPhysStartRef.current = performance.now();
      slamImpactDirRef.current = [
        THREE.MathUtils.clamp(slam3D.origin[0] / 2.2, -1, 1),
        THREE.MathUtils.clamp(slam3D.origin[2] / 1.5, -1, 1),
      ];
    }
  }, [slam3D]);

  useFrame(() => {
    const startAt = slamPhysStartRef.current;
    if (startAt === null) return;
    const ms = performance.now() - startAt;
    if (ms >= 680) {
      if (tableImpactRef.current) {
        tableImpactRef.current.position.y = 0;
        tableImpactRef.current.rotation.set(0, 0, 0);
      }
      if (centerHopRef.current) {
        centerHopRef.current.position.y = 0;
      }
      slamPhysStartRef.current = null;
      return;
    }

    const s = ms / 1000;
    // Heavy mahogany table downward punch + damped spring shudder + subtle directional tilt
    if (tableImpactRef.current) {
      const env = Math.exp(-s * 7.5);
      const dip = -Math.sin(Math.min(1, ms / 95) * Math.PI) * 0.062;
      const shudder = Math.sin(s * 42) * env * 0.018;
      tableImpactRef.current.position.y = dip + shudder;
      const [dx, dz] = slamImpactDirRef.current;
      tableImpactRef.current.rotation.x = dz * env * 0.024 * Math.sin(Math.min(1, ms / 120) * Math.PI);
      tableImpactRef.current.rotation.z = -dx * env * 0.022 * Math.sin(Math.min(1, ms / 120) * Math.PI);
    }

    // Center deck & casino plaque stacks physically jump off the felt and clatter back down
    if (centerHopRef.current) {
      let hop = 0;
      if (ms > 18 && ms < 270) {
        const p = (ms - 18) / 252;
        hop = Math.sin(p * Math.PI) * 0.115;
      } else if (ms >= 270 && ms < 460) {
        const p = (ms - 270) / 190;
        hop = Math.sin(p * Math.PI) * 0.038;
      }
      centerHopRef.current.position.y = hop;
    }
  });

  // Capture dealt card coordinates during REVEAL so leaving REVEAL sweeps them back to the deck
  const lastCardsRef = useRef<SweepCardSpec[]>([]);
  const prevStatusRef = useRef<RoomStatus>(room.status);
  const [sweepBatch, setSweepBatch] = useState<SweepCardSpec[]>([]);

  useEffect(() => {
    if (reveal && round) {
      const list: SweepCardSpec[] = [];
      opponents.forEach((p, idx) => {
        const pose = seat3DPose(idx, opponents.length);
        const rightX = Math.cos(pose.yaw);
        const rightZ = -Math.sin(pose.yaw);
        const inHand = !!(round.hands?.[p.id] || round.dealOrder?.includes(p.id));
        if (!inHand) return;
        for (let i = 0; i < 3; i++) {
          const spread = (i - 1) * 0.3 * pose.scale;
          list.push({
            pos: [pose.cardsPos[0] + rightX * spread, pose.cardsPos[1] + i * 0.003, pose.cardsPos[2] + rightZ * spread],
            yaw: pose.yaw + (i - 1) * -0.14,
            scale: pose.scale * 0.92,
          });
        }
      });
      lastCardsRef.current = list;
    }
  }, [reveal, round, opponents]);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = room.status;
    if (prev === 'REVEAL' && (room.status === 'BETTING' || room.status === 'LOBBY') && lastCardsRef.current.length > 0) {
      setSweepBatch(lastCardsRef.current);
      const t = setTimeout(() => setSweepBatch([]), ANIM.cardSweepMs + 180);
      return () => clearTimeout(t);
    }
  }, [room.status]);

  return (
    <>
      {/* Lean 3-Light 1930s Theatrical Salon Rig (fast on integrated laptop GPUs) */}
      <hemisphereLight args={['#ffe6bc', '#34110d', 1.12]} />
      <spotLight
        position={[0, 5.2, 0.8]}
        angle={0.76}
        penumbra={0.62}
        intensity={50}
        color="#ffebb8"
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-near={1.5}
        shadow-camera-far={9.5}
        shadow-bias={-0.0006}
      />
      {/* Warm backlighting from the arched Art Deco sunburst window */}
      <pointLight position={[0, 2.2, -4.6]} intensity={18} distance={13} color="#ffcf7d" />

      {/* Dedicated spotlight mounted ONLY during active big-win REVEAL drama */}
      {reveal && drama !== 'none' && winnerFocus !== null && (
        <WinnerSpotlight3D target={winnerFocus} active />
      )}

      {/* 3D 1930s Grand Gambling Salon Room + 10 2D Spectators + Dust + Reveal Drama Beams */}
      <SalonRoom3D drama={drama} />

      {/* 3D Mahogany Greek-Key Table & Olive-Emerald Felt (jolts physically on Table Slam) */}
      <group ref={tableImpactRef}>
        <CardTable3D />

        {/* 3D Expanding Golden-Crimson Shockwave + Dust Burst on Table Slam */}
        <TableSlamFx3D slam={slam3D} />

        {/* Center felt props (DeckShoe + Cào rùa pot + local plaques) hop & clatter on Table Slam */}
        <group ref={centerHopRef}>
          {/* Physical 3D DeckShoe on the felt during BETTING, DEALING & REVEAL */}
          {!lobby && round && (
            <DeckShoe3D
              position={deckPos}
              phase={betting ? 'BETTING' : dealing ? 'DEALING' : 'REVEAL'}
              roundNumber={round.roundNumber}
              playerCount={room.players.length}
              cardBack={cardBack}
              dealTargets={dealTargets}
            />
          )}

          {/* Card sweep transition when exiting REVEAL into the next round */}
          {sweepBatch.length > 0 && (
            <SweepingCards3D cards={sweepBatch} deckPos={deckPos} cardBack={cardBack} />
          )}

          {/* Cào rùa shared center casino plaque fortress */}
          {isRua && round && ruaPotTotal > 0 && (
            <PlaqueStack3D position={[0.46, 0, -0.02]} amount={ruaPotTotal} columns={3} slideTo={ruaWinnerPos} />
          )}

          {/* Local player's towering 3D casino plaque stack at the front-right edge of the felt */}
          {round && me && (myBet ?? 0) > 0 && (
            <PlaqueStack3D
              position={MY_PLAQUE_POS}
              amount={myBet!}
              onyx={mySeatIndex % 2 === 1}
              columns={2}
              slideTo={!isRua && reveal && myOutcome === 'lose' && !me.isCai ? caiPlaquePos : null}
            />
          )}
        </group>
      </group>

      {/* Lobby room-code & readiness banner hovering cleanly over upper-center felt */}
      {lobby && (
        <Html
          position={[0, isRua ? 0.44 : 0.34, isRua ? -0.45 : -0.22]}
          center
          distanceFactor={4.7}
          zIndexRange={[12, 0]}
        >
          <div className="felt-banner pointer-events-none select-none animate-fade-up">
            <GoldText className="felt-banner-code">{room.id}</GoldText>
            <div className={`felt-banner-status ${canStart ? '' : 'waiting'}`}>
              {canStart ? 'Sẵn sàng để chia bài' : 'Chờ người chơi…'}
            </div>
            <div className="felt-banner-count">
              {readyCons}/{Math.max(0, connectedCount - 1)} con sẵn sàng
            </div>
            {isRua && <div className="felt-banner-count">Cược {formatChips(room.config.minBet)}/người</div>}
          </div>
        </Html>
      )}

      {/* Betting live progress strip tucked behind center deck (never over foreground hand) */}
      {betting && round && (
        <Html position={[0, 0.16, -0.42]} center distanceFactor={5.8} zIndexRange={[10, 0]}>
          <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-gold/35 bg-[#12200a]/85 px-3 py-1 font-display text-xs font-bold tracking-wider text-pearl shadow-soft">
            {round.modifier === 'BLIND_BETS' && round.betPlacedIds
              ? round.betPlacedIds.length
              : room.players.filter(
                  (p) => !p.isCai && (p.id === me?.id ? (myBet ?? 0) : (round.bets[p.id] ?? 0)) > 0,
                ).length}
            /{room.players.filter((p) => !p.isCai).length} con đã cược
          </div>
        </Html>
      )}

      {/* 1930s Shanghai Female Croupier ("Nữ Dealer") standing beside the DeckShoe */}
      <Dealer2D
        position={dealerPose.dealerPos}
        yaw={dealerPose.yaw}
        scale={dealerPose.scale}
        status={room.status}
        roundNumber={round?.roundNumber ?? 0}
        playerCount={room.players.length}
        drama={drama}
        dealTargets={dealTargets}
        slamId={slamEvent?.id ?? null}
      />

      {/* Opponents seated around the table (scales cleanly 2–16 players) */}
      {opponents.map((p, i) => {
        const oppOutcome = reveal && round && round.hands?.[p.id] ? seatOutcome(p, round) : null;
        const slideTo = !isRua && reveal && !p.isCai && oppOutcome === 'lose' ? caiPlaquePos : null;
        const slamReaction = slamEvent
          ? { id: slamEvent.id, role: slamEvent.playerId === p.id ? ('slammer' as const) : ('bystander' as const) }
          : null;
        return (
          <Seat3D
            key={p.id}
            player={p}
            status={room.status}
            round={round ?? undefined}
            opponentIndex={i}
            opponentCount={opponents.length}
            seatIndex={room.players.findIndex((q) => q.id === p.id)}
            seatCount={room.players.length}
            deckOrigin={deckPos}
            cardBack={cardBack}
            isLastFlipper={dealing && remainingFlippers > 0 && remainingFlippers <= 2}
            plaqueSlideTo={slideTo}
            callout={callouts[p.id]}
            slamReaction={slamReaction}
          />
        );
      })}

      {/* First-Person 3D Hand holding your 3 interactive click/drag-to-flip cards */}
      {(dealing || reveal) && round && me && myCards && (
        <PlayerHand3D
          cards={myCards}
          roundNumber={round.roundNumber}
          playerCount={room.players.length}
          mySeatIndex={mySeatIndex}
          cardBack={cardBack}
          flippedMask={flippedMask}
          golden={reveal && myCao}
          dim={reveal && myOutcome === 'lose'}
          onFlipCard={(idx) => onFlipCard(idx as 0 | 1 | 2)}
          onCardHover={onCardHover}
          onSetOrbitEnabled={setOrbitEnabled}
        />
      )}

      {/* Dynamic Seated POV Camera Director with right-drag lock & micro-shake */}
      <CameraRig3D
        controlsRef={controlsRef}
        resetToken={resetCamToken}
        status={room.status}
        round={round}
        drama={drama}
        winnerFocus={winnerFocus}
        shakeEvent={shakeEvent}
      />
    </>
  );
}

/**
 * Lightweight rolling-FPS adaptive DPR controller:
 * Keeps HiDPI screens crisp (up to 1.35x) on fast GPUs while automatically
 * stepping down to 0.85–1.0x if frame time exceeds 30ms (<33fps) so ordinary
 * office laptops stay smoothly above 30fps without manual settings.
 */
function AdaptiveDpr3D() {
  const { setDpr, gl } = useThree();
  const sampleTimeRef = useRef(0);
  const sampleFramesRef = useRef(0);
  const currentDprRef = useRef(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.25));

  useFrame((_, delta) => {
    if (delta > 0.25) return; // ignore tab-switch / background stalls
    sampleTimeRef.current += delta;
    sampleFramesRef.current += 1;
    if (sampleTimeRef.current < 1.5) return;

    const avgMs = (sampleTimeRef.current / sampleFramesRef.current) * 1000;
    sampleTimeRef.current = 0;
    sampleFramesRef.current = 0;

    const maxDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.25);
    let next = currentDprRef.current;
    if (avgMs > 26 && next > 0.85) {
      next = Math.max(0.85, Number((next - 0.15).toFixed(2)));
    } else if (avgMs < 18 && next < maxDpr) {
      next = Math.min(maxDpr, Number((next + 0.1).toFixed(2)));
    }
    if (Math.abs(next - currentDprRef.current) >= 0.05) {
      currentDprRef.current = next;
      setDpr(next);
      gl.setPixelRatio(next);
    }
  });

  return null;
}

function WinnerSpotlight3D({
  target,
  active,
}: {
  target: [number, number, number] | null;
  active: boolean;
}) {
  const lightRef = useRef<THREE.SpotLight>(null);
  const targetObj = useMemo(() => new THREE.Object3D(), []);
  const scratchTarget = useMemo(() => new THREE.Vector3(), []);
  const { scene } = useThree();

  useEffect(() => {
    scene.add(targetObj);
    return () => {
      scene.remove(targetObj);
    };
  }, [scene, targetObj]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    if (target) {
      scratchTarget.set(target[0], target[1], target[2]);
      targetObj.position.lerp(scratchTarget, Math.min(1, dt * 8));
    }
    if (lightRef.current) {
      lightRef.current.target = targetObj;
      const desired = active ? 55 : 0;
      lightRef.current.intensity = THREE.MathUtils.lerp(lightRef.current.intensity, desired, Math.min(1, dt * 6));
    }
  });

  return (
    <spotLight
      ref={lightRef}
      position={[0, 4.4, 0.2]}
      angle={0.42}
      penumbra={0.55}
      intensity={0}
      color="#ffe28a"
      distance={11}
    />
  );
}

/**
 * Dynamic seated camera rig:
 * - Gently shifts POV between BETTING, DEALING, and big-win REVEAL focus.
 * - Immediately respects right-drag OrbitControls (`userLockedRef`) so the
 *   camera never fights the player.
 * - Applies decaying zero-drift micro-shake on big wins or Table Slam.
 */
function CameraRig3D({
  controlsRef,
  resetToken,
  status,
  round,
  drama,
  winnerFocus,
  shakeEvent,
}: {
  controlsRef: React.RefObject<OrbitControlsImpl>;
  resetToken: number;
  status: RoomStatus;
  round: RoundView | null;
  drama: SalonDrama;
  winnerFocus: [number, number, number] | null;
  shakeEvent: ShakeEvent | null;
}) {
  const { camera } = useThree();
  const userLockedRef = useRef(false);
  const shakeStartRef = useRef<number | null>(null);
  const shakeIntensityRef = useRef(0);
  const shakeDurationRef = useRef<number>(ANIM.cameraShakeMs);
  const shakeIsSlamRef = useRef(false);
  const lastShakeOffsetRef = useRef(new THREE.Vector3());
  const lastRollRef = useRef(0);
  const winnerFocusAtRef = useRef<number | null>(null);
  const desiredPosRef = useRef(DEFAULT_CAM_POS.clone());
  const desiredTargetRef = useRef(DEFAULT_CAM_TARGET.clone());
  const scratchFocusRef = useRef(new THREE.Vector3());
  const prevDramaRef = useRef<SalonDrama>('none');
  const prevShakeIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (resetToken > 0) userLockedRef.current = false;
  }, [resetToken]);

  const roundNum = round?.roundNumber ?? null;
  useEffect(() => {
    if (roundNum != null) userLockedRef.current = false;
  }, [roundNum]);

  useEffect(() => {
    if (drama !== 'none' && prevDramaRef.current === 'none') {
      winnerFocusAtRef.current = performance.now();
      shakeStartRef.current = performance.now();
      shakeIntensityRef.current = drama === 'crimson-burst' ? 0.095 : 0.06;
      shakeDurationRef.current = ANIM.cameraShakeMs;
      shakeIsSlamRef.current = false;
    } else if (drama === 'none') {
      winnerFocusAtRef.current = null;
    }
    prevDramaRef.current = drama;
  }, [drama]);

  useEffect(() => {
    if (shakeEvent && shakeEvent.id !== prevShakeIdRef.current) {
      prevShakeIdRef.current = shakeEvent.id;
      shakeStartRef.current = performance.now();
      shakeIntensityRef.current = Math.max(shakeIntensityRef.current, shakeEvent.intensity);
      shakeIsSlamRef.current = Boolean(shakeEvent.isSlam);
      shakeDurationRef.current = shakeEvent.isSlam ? 660 : ANIM.cameraShakeMs;
    }
  }, [shakeEvent]);

  useFrame((_, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const dt = Math.min(Math.max(delta, 0), 0.05);

    // Undo previous frame's shake offset & roll before lerping/updating so camera never drifts
    camera.position.sub(lastShakeOffsetRef.current);
    lastShakeOffsetRef.current.set(0, 0, 0);
    if (lastRollRef.current !== 0) {
      camera.rotation.z -= lastRollRef.current;
      lastRollRef.current = 0;
    }

    if (!userLockedRef.current) {
      if (status === 'BETTING') {
        desiredPosRef.current.copy(BETTING_CAM_POS);
        desiredTargetRef.current.copy(BETTING_CAM_TARGET);
      } else if (status === 'DEALING') {
        desiredPosRef.current.copy(DEALING_CAM_POS);
        desiredTargetRef.current.copy(DEALING_CAM_TARGET);
      } else {
        desiredPosRef.current.copy(DEFAULT_CAM_POS);
        desiredTargetRef.current.copy(DEFAULT_CAM_TARGET);
      }

      if (
        status === 'REVEAL' &&
        winnerFocus &&
        winnerFocusAtRef.current !== null &&
        performance.now() - winnerFocusAtRef.current < 1800
      ) {
        scratchFocusRef.current.set(winnerFocus[0], winnerFocus[1], winnerFocus[2]);
        desiredTargetRef.current.lerp(scratchFocusRef.current, 0.22);
      }

      const k = Math.min(1, dt * 4.5);
      camera.position.lerp(desiredPosRef.current, k);
      ctrl.target.lerp(desiredTargetRef.current, k);
      ctrl.update();
    }

    // Apply decaying multi-axis punch & shake for this frame only
    if (shakeStartRef.current !== null) {
      const elapsed = performance.now() - shakeStartRef.current;
      const duration = shakeDurationRef.current;
      if (elapsed < duration) {
        const s = elapsed / 1000;
        if (shakeIsSlamRef.current) {
          const env = Math.exp(-s * 5.4) * shakeIntensityRef.current;
          const punch = Math.sin(Math.min(1, elapsed / 115) * Math.PI);
          lastShakeOffsetRef.current.set(
            Math.sin(s * 68) * env * 0.9,
            -punch * 0.11 + Math.cos(s * 58) * env * 1.15,
            -punch * 0.14 + Math.sin(s * 44) * env * 0.45,
          );
          lastRollRef.current = Math.sin(s * 48) * env * 0.16;
          camera.position.add(lastShakeOffsetRef.current);
          camera.rotation.z += lastRollRef.current;
        } else {
          const env = Math.exp(-s * 10) * shakeIntensityRef.current;
          lastShakeOffsetRef.current.set(
            Math.sin(s * 54) * env,
            Math.cos(s * 48) * env * 0.75,
            0,
          );
          camera.position.add(lastShakeOffsetRef.current);
        }
      } else {
        shakeStartRef.current = null;
        shakeIntensityRef.current = 0;
        shakeIsSlamRef.current = false;
      }
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      target={[DEFAULT_CAM_TARGET.x, DEFAULT_CAM_TARGET.y, DEFAULT_CAM_TARGET.z]}
      mouseButtons={{
        LEFT: undefined,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      }}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.58}
      zoomSpeed={0.65}
      minDistance={2.45}
      maxDistance={5.4}
      minPolarAngle={0.45}
      maxPolarAngle={1.22}
      minAzimuthAngle={-0.98}
      maxAzimuthAngle={0.98}
      onStart={() => {
        userLockedRef.current = true;
      }}
    />
  );
}

class SceneErrorBoundary extends Component<
  { children: ReactNode; onError?: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(): void {
    this.props.onError?.();
  }

  render(): ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
