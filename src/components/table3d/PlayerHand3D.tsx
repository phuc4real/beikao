import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Card } from '@/features/cao';
import type { CardBackDesign } from '@/utils/prefs';
import { ANIM } from '@/config/animation';
import { DEAL_STEP_MS } from '@/components/table/seatGeometry';
import { CARD_H, CARD_T, CARD_W } from './geometry';
import { createSpring, stepSpring } from './spring';
import { getCardBackTexture, getCardFaceTexture, getSheenTexture } from './textures';

const HAND_SHEEN_GEO = new THREE.PlaneGeometry(CARD_W * 0.96, CARD_H * 0.96);

/**
 * First-person 3D left hand + white tuxedo sleeve anchored to the POV camera
 * (inspired by *The Poker Saint* & *Balatro*), holding your 3 fanned 3D cards
 * with full visibility of the cuff & cufflink above the cleared bottom area.
 *
 * Each card supports TWO tactile ways to reveal:
 * 1. Click / tap to snap-flip smoothly with spring overshoot.
 * 2. Press & drag (horizontally or upward) to scrub the 3D flip angle in real
 *    time ("nặn/kéo lật bài") — pulls slightly closer toward your eyes while
 *    glowing gold; drag past 32% to latch open with a crisp snap, or release
 *    early to spring back face-down.
 */
export function PlayerHand3D({
  cards,
  roundNumber,
  playerCount,
  mySeatIndex,
  cardBack,
  flippedMask,
  golden,
  dim,
  onFlipCard,
  onSetOrbitEnabled,
  onCardHover,
}: {
  cards: Card[];
  roundNumber: number;
  playerCount: number;
  mySeatIndex: number;
  cardBack: CardBackDesign;
  flippedMask: [boolean, boolean, boolean];
  golden: boolean;
  dim: boolean;
  onFlipCard: (cardIndex: number) => void;
  /** Synchronous lock on OrbitControls so hovering/dragging cards never spins the camera. */
  onSetOrbitEnabled: (enabled: boolean) => void;
  /** Optional audio micro-foley callback when hovering an unflipped card. */
  onCardHover?: (cardIndex: number) => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const swayRef = useRef<THREE.Group>(null);
  const mountedAt = useRef<number>(performance.now());
  const hoveredCountRef = useRef(0);
  const hoveredIndexRef = useRef<number | null>(null);
  const activeDragProgressRef = useRef<number>(0);
  const draggingRef = useRef(false);

  useEffect(() => {
    mountedAt.current = performance.now();
  }, [roundNumber]);

  // Always restore OrbitControls cleanly on unmount
  useEffect(() => {
    return () => {
      onSetOrbitEnabled(true);
      document.body.style.cursor = 'auto';
    };
  }, [onSetOrbitEnabled]);

  const handleHoverChange = (index: number, delta: 1 | -1) => {
    hoveredCountRef.current = Math.max(0, hoveredCountRef.current + delta);
    if (delta === 1) {
      hoveredIndexRef.current = index;
    } else if (hoveredIndexRef.current === index) {
      hoveredIndexRef.current = null;
    }
    if (!draggingRef.current) {
      onSetOrbitEnabled(hoveredCountRef.current === 0);
    }
  };

  const handleDragChange = (dragging: boolean) => {
    draggingRef.current = dragging;
    if (!dragging) activeDragProgressRef.current = 0;
    onSetOrbitEnabled(!dragging && hoveredCountRef.current === 0);
  };

  const dealDelays = useMemo(
    () => [0, 1, 2].map((i) => (i * playerCount + mySeatIndex) * DEAL_STEP_MS),
    [playerCount, mySeatIndex],
  );

  // Keep the 3D hand framed cleanly in the lower foreground — showing all 3
  // cards plus the white tuxedo sleeve, dress cuff, and gold cufflink.
  const localOffset = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock }) => {
    if (!rootRef.current) return;
    const persp = camera as THREE.PerspectiveCamera;
    const aspect = persp.aspect ?? 1.6;
    const isPortrait = aspect < 0.85;
    const isSquare = aspect < 1.35;

    const zDist = isPortrait ? -2.35 : isSquare ? -1.96 : -1.82;
    const yOff = isPortrait ? -0.29 : isSquare ? -0.24 : -0.22;
    localOffset.set(0, yOff, zDist);
    localOffset.applyQuaternion(camera.quaternion);
    rootRef.current.position.copy(camera.position).add(localOffset);
    rootRef.current.quaternion.copy(camera.quaternion);

    const s = isPortrait ? 0.58 : isSquare ? 0.62 : 0.64;
    rootRef.current.scale.setScalar(s);

    if (swayRef.current) {
      const t = clock.elapsedTime;
      swayRef.current.position.y = Math.sin(t * 1.7) * 0.006;
      swayRef.current.rotation.z = Math.sin(t * 1.1) * 0.008;
    }
  });

  const allFlipped = flippedMask[0] && flippedMask[1] && flippedMask[2];

  return (
    <group ref={rootRef}>
      <group ref={swayRef}>
        {/* Dedicated soft warm fill light so your cards always read crystal-clear */}
        <pointLight position={[0.15, 0.4, 0.95]} intensity={2.3} distance={3.2} color="#fff6e0" />

        {/* Stylized 3D Left Hand + White Tuxedo Cuff gripping the card fan */}
        <TuxedoHandMesh
          mountedAt={mountedAt}
          roundNumber={roundNumber}
          dealDelays={dealDelays}
          activeDragProgressRef={activeDragProgressRef}
        />

        {/* The 3 interactive fanned cards */}
        {cards.slice(0, 3).map((card, i) => (
          <InteractiveHandCard3D
            key={`${roundNumber}-hand-${i}`}
            index={i}
            card={card}
            cardBack={cardBack}
            mountedAt={mountedAt}
            dealDelayMs={dealDelays[i] ?? 0}
            isFlipped={flippedMask[i] ?? false}
            golden={golden && allFlipped}
            dim={dim && allFlipped}
            hoveredIndexRef={hoveredIndexRef}
            activeDragProgressRef={activeDragProgressRef}
            onFlip={() => onFlipCard(i)}
            onHoverChange={(d) => handleHoverChange(i, d)}
            onDragChange={handleDragChange}
            onCardHover={onCardHover}
          />
        ))}
      </group>
    </group>
  );
}

/** Stylized low-poly 1930s tuxedo sleeve, gold cufflink & left hand with wrist recoil. */
function TuxedoHandMesh({
  mountedAt,
  roundNumber,
  dealDelays,
  activeDragProgressRef,
}: {
  mountedAt: React.MutableRefObject<number>;
  roundNumber: number;
  dealDelays: number[];
  activeDragProgressRef: React.MutableRefObject<number>;
}) {
  const handRef = useRef<THREE.Group>(null);
  const triggeredRef = useRef<[boolean, boolean, boolean]>([false, false, false]);
  const recoilYSpring = useRef(createSpring(0));
  const recoilRotSpring = useRef(createSpring(0));

  useEffect(() => {
    triggeredRef.current = [false, false, false];
    recoilYSpring.current.value = 0;
    recoilYSpring.current.velocity = 0;
    recoilRotSpring.current.value = 0;
    recoilRotSpring.current.velocity = 0;
  }, [roundNumber]);

  useFrame((_, delta) => {
    const g = handRef.current;
    if (!g) return;
    const elapsed = performance.now() - mountedAt.current;

    for (let i = 0; i < 3; i++) {
      const catchAt = (dealDelays[i] ?? 0) + ANIM.dealFlightMs;
      if (!triggeredRef.current[i] && elapsed >= catchAt) {
        triggeredRef.current[i] = true;
        recoilYSpring.current.velocity -= 0.42;
        recoilRotSpring.current.velocity += 0.72;
      }
    }

    const ry = stepSpring(recoilYSpring.current, 0, 210, 18, delta);
    const rr = stepSpring(recoilRotSpring.current, 0, 200, 17, delta);
    const dragP = activeDragProgressRef.current;

    g.position.set(-0.36, -0.22 + ry - dragP * 0.012, -0.02 + dragP * 0.03);
    g.rotation.set(0.1, 0.18, -0.26 + rr + dragP * 0.05);
  });

  return (
    <group ref={handRef} position={[-0.36, -0.22, -0.02]} rotation={[0.1, 0.18, -0.26]}>
      {/* White tuxedo jacket sleeve & crisp dress cuff */}
      <mesh position={[-0.42, -0.26, 0.08]} rotation={[0, 0, -0.52]}>
        <cylinderGeometry args={[0.1, 0.125, 0.72, 12]} />
        <meshStandardMaterial color="#efe8d8" roughness={0.55} />
      </mesh>
      <mesh position={[-0.14, -0.09, 0.04]} rotation={[0, 0, -0.52]}>
        <cylinderGeometry args={[0.092, 0.098, 0.14, 12]} />
        <meshStandardMaterial color="#fffdf7" roughness={0.42} />
      </mesh>
      {/* Gold cufflink stud */}
      <mesh position={[-0.18, -0.15, 0.12]}>
        <sphereGeometry args={[0.024, 10, 10]} />
        <meshStandardMaterial color="#e8c367" metalness={0.85} roughness={0.22} />
      </mesh>
      {/* Stylized palm */}
      <mesh position={[0.12, 0.06, -0.03]} rotation={[0, 0, -0.18]}>
        <boxGeometry args={[0.24, 0.18, 0.09]} />
        <meshStandardMaterial color="#e0b08a" roughness={0.62} />
      </mesh>
      {/* Thumb wrapping gently onto the front lower-left corner of the fan */}
      <mesh position={[0.22, 0.12, 0.05]} rotation={[0.15, -0.2, -0.55]}>
        <capsuleGeometry args={[0.03, 0.1, 6, 10]} />
        <meshStandardMaterial color="#e2b38e" roughness={0.6} />
      </mesh>
      {/* Curled fingers supporting behind the card fan */}
      {[0, 1, 2].map((f) => (
        <mesh key={f} position={[0.21 + f * 0.04, 0.07 - f * 0.03, -0.08]} rotation={[0.2, 0, -0.1]}>
          <capsuleGeometry args={[0.025, 0.1, 6, 8]} />
          <meshStandardMaterial color="#d4a079" roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

function InteractiveHandCard3D({
  index,
  card,
  cardBack,
  mountedAt,
  dealDelayMs,
  isFlipped,
  golden,
  dim,
  hoveredIndexRef,
  activeDragProgressRef,
  onFlip,
  onHoverChange,
  onDragChange,
  onCardHover,
}: {
  index: number;
  card: Card;
  cardBack: CardBackDesign;
  mountedAt: React.MutableRefObject<number>;
  dealDelayMs: number;
  isFlipped: boolean;
  golden: boolean;
  dim: boolean;
  hoveredIndexRef: React.MutableRefObject<number | null>;
  activeDragProgressRef: React.MutableRefObject<number>;
  onFlip: () => void;
  onHoverChange: (delta: 1 | -1) => void;
  onDragChange: (dragging: boolean) => void;
  onCardHover?: (cardIndex: number) => void;
}) {
  // Outer group holds fan position & Z-tilt; inner mesh holds ONLY local Y-flip
  // so flipping never reverses the fan angle (avoids Euler XYZ twist glitches).
  const slotRef = useRef<THREE.Group>(null);
  const cardMeshRef = useRef<THREE.Mesh>(null);
  const sheenRef = useRef<THREE.Mesh>(null);
  const sheenStartRef = useRef<number | null>(null);
  const wasFlippedRef = useRef(isFlipped);
  const [hovered, setHovered] = useState(false);

  const flipSpringRef = useRef(createSpring(isFlipped ? 1 : 0));
  const liftSpringRef = useRef(createSpring(0));
  const pushXSpringRef = useRef(createSpring(0));
  const tiltXSpringRef = useRef(createSpring(0));
  const tiltYSpringRef = useRef(createSpring(0));
  const pointerTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragProgressRef = useRef<number | null>(null);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupDragRef.current?.(), []);

  const faceTex = useMemo(() => getCardFaceTexture(card, golden), [card, golden]);
  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);
  const isHighCard = golden || ['A', 'J', 'Q', 'K'].includes(card.rank);
  const sheenMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: getSheenTexture(),
        color: isHighCard ? '#ffe082' : '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [isHighCard],
  );

  useEffect(() => {
    if (isFlipped && !wasFlippedRef.current) {
      sheenStartRef.current = performance.now() + ANIM.flipMs * 0.35;
    }
    wasFlippedRef.current = isFlipped;
  }, [isFlipped]);

  useEffect(() => {
    return () => {
      sheenMat.dispose();
    };
  }, [sheenMat]);

  // Memoize materials ONLY on texture/state (never reallocate on hover!).
  const materials = useMemo(() => {
    const tint = dim ? '#9a948c' : '#ffffff';
    const edge = new THREE.MeshStandardMaterial({
      color: golden ? '#f0c862' : '#ece3cd',
      roughness: 0.45,
      emissive: new THREE.Color('#d9aa42'),
      emissiveIntensity: 0,
    });
    const front = new THREE.MeshStandardMaterial({
      map: faceTex,
      color: tint,
      roughness: golden ? 0.22 : 0.34,
      metalness: golden ? 0.3 : 0.04,
      emissive: golden ? new THREE.Color('#c99220') : new THREE.Color('#000000'),
      emissiveIntensity: golden ? 0.22 : 0,
    });
    const back = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.4,
      emissive: new THREE.Color('#8c5d18'),
      emissiveIntensity: 0,
    });
    return { list: [edge, edge, edge, edge, front, back], edge, back };
  }, [faceTex, backTex, golden, dim]);

  useEffect(() => {
    return () => {
      new Set(materials.list).forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = isFlipped ? 'pointer' : 'grab';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, isFlipped]);

  const baseX = (index - 1) * 0.36;
  const baseY = -Math.abs(index - 1) * 0.03;
  const baseZ = index * 0.022;
  const baseRotZ = -(index - 1) * 0.13;

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation?.();
    const elapsed = performance.now() - mountedAt.current;
    if (elapsed < dealDelayMs + ANIM.dealFlightMs * 0.75) return;
    if (isFlipped) return;

    cleanupDragRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let maxTravel = 0;
    dragProgressRef.current = flipSpringRef.current.value;
    activeDragProgressRef.current = dragProgressRef.current;
    onDragChange(true);
    document.body.style.cursor = 'grabbing';

    const onMove = (ev: PointerEvent) => {
      const dx = Math.abs(ev.clientX - startX);
      const dy = Math.max(0, startY - ev.clientY);
      const travel = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (travel > maxTravel) maxTravel = travel;
      // 85px horizontal or upward drag scrubs a full 180° flip smoothly
      const nextP = Math.min(1, Math.max(dx, dy) / 85);
      dragProgressRef.current = nextP;
      activeDragProgressRef.current = nextP;
    };

    const detach = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      cleanupDragRef.current = null;
      dragProgressRef.current = null;
      activeDragProgressRef.current = 0;
      onDragChange(false);
      document.body.style.cursor = 'auto';
    };

    const finish = () => {
      const finalPeel = dragProgressRef.current ?? 0;
      detach();

      // Quick click/tap (<14px movement) OR peeled past 32% → latch fully face-up!
      if (maxTravel < 14 || finalPeel >= 0.32) {
        onFlip();
      }
    };

    cleanupDragRef.current = detach;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.05);
    const slot = slotRef.current;
    const mesh = cardMeshRef.current;
    if (!slot || !mesh) return;
    const elapsed = performance.now() - mountedAt.current;

    // 1. Waiting for this card's round-robin deal slot
    if (elapsed < dealDelayMs) {
      slot.visible = false;
      return;
    }
    slot.visible = true;

    // 2. Deal-in flight from the table's DeckShoe straight into your 3D hand
    const flightElapsed = elapsed - dealDelayMs;
    if (flightElapsed < ANIM.dealFlightMs) {
      const t = flightElapsed / ANIM.dealFlightMs;
      const e = 1 - Math.pow(1 - t, 3);
      slot.position.set(
        THREE.MathUtils.lerp(0, baseX, e),
        THREE.MathUtils.lerp(0.36, baseY, e) + Math.sin(t * Math.PI) * 0.14,
        THREE.MathUtils.lerp(-1.5, baseZ, e),
      );
      slot.rotation.set(THREE.MathUtils.lerp(-0.85, -0.06, e), 0, THREE.MathUtils.lerp(0.45, baseRotZ, e));
      mesh.rotation.set(0, Math.PI, 0);
      return;
    }

    // 3. Spring-driven flip (crisp snap with overshoot when released past latch threshold)
    const dragging = dragProgressRef.current !== null;
    const targetP = dragging ? dragProgressRef.current! : isFlipped ? 1 : 0;
    const p = stepSpring(
      flipSpringRef.current,
      targetP,
      dragging ? 380 : 220,
      dragging ? 28 : 18,
      dt,
    );

    const activeHover = hovered && !isFlipped;
    const targetLift = dragging ? 0.14 : hovered ? 0.095 : 0;
    const lift = stepSpring(liftSpringRef.current, targetLift, 240, 18, dt);

    // Elastic push-apart for sibling cards when hovering one card (Balatro feel)
    const hoveredIdx = hoveredIndexRef.current;
    const targetPushX =
      hoveredIdx !== null && hoveredIdx !== index ? Math.sign(index - hoveredIdx) * 0.055 : 0;
    const pushX = stepSpring(pushXSpringRef.current, targetPushX, 240, 19, dt);

    // Subtle 3D tilt following cursor over the card
    const targetTiltX = hovered && !dragging ? -pointerTiltRef.current.y * 0.14 : 0;
    const targetTiltY = hovered && !dragging ? pointerTiltRef.current.x * 0.18 : 0;
    const tiltX = stepSpring(tiltXSpringRef.current, targetTiltX, 220, 18, dt);
    const tiltY = stepSpring(tiltYSpringRef.current, targetTiltY, 220, 18, dt);

    // Card edge & back glow intensifies smoothly with peel progress
    const targetGlow = dragging ? 0.35 + (dragProgressRef.current ?? 0) * 0.65 : activeHover ? 0.45 : 0;
    const glowK = Math.min(1, dt * 14);
    materials.edge.emissiveIntensity = THREE.MathUtils.lerp(materials.edge.emissiveIntensity, targetGlow, glowK);
    materials.back.emissiveIntensity = THREE.MathUtils.lerp(materials.back.emissiveIntensity, targetGlow * 0.5, glowK);

    // Peel gravity pulls card slightly closer to the camera eyes while dragging
    const dragPullZ = dragging ? (dragProgressRef.current ?? 0) * 0.09 : 0;
    const clampedP = Math.max(0, Math.min(1, p));
    const flipArc = Math.sin(clampedP * Math.PI);

    slot.position.set(
      baseX + pushX,
      baseY + lift + flipArc * 0.08,
      baseZ + lift * 0.85 + flipArc * 0.14 + dragPullZ,
    );
    slot.rotation.set(-0.06 + tiltX, tiltY, baseRotZ * (1 - flipArc * 0.35));

    // Inner mesh rotates around its vertical spine (Y: Math.PI → 0, retaining subtle spring overshoot)
    mesh.rotation.set(-flipArc * 0.18, Math.PI * (1 - p), 0);

    // 3D specular sheen sweep right after the card crosses 90° face-up
    if (sheenRef.current) {
      if (sheenStartRef.current !== null) {
        const age = performance.now() - sheenStartRef.current;
        if (age >= 0 && age < ANIM.sheenMs) {
          const sp = age / ANIM.sheenMs;
          sheenMat.opacity = Math.sin(sp * Math.PI) * (isHighCard ? 0.92 : 0.65);
          sheenRef.current.visible = true;
        } else if (age >= ANIM.sheenMs) {
          sheenMat.opacity = 0;
          sheenRef.current.visible = false;
          sheenStartRef.current = null;
        }
      } else {
        sheenRef.current.visible = false;
      }
    }
  });

  return (
    <group ref={slotRef} visible={false}>
      <mesh
        ref={cardMeshRef}
        material={materials.list}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          onHoverChange(1);
          if (!isFlipped) onCardHover?.(index);
        }}
        onPointerMove={(e) => {
          if (e.uv) {
            pointerTiltRef.current.x = (e.uv.x - 0.5) * 2;
            pointerTiltRef.current.y = (e.uv.y - 0.5) * 2;
          }
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          pointerTiltRef.current.x = 0;
          pointerTiltRef.current.y = 0;
          onHoverChange(-1);
        }}
        onPointerDown={handlePointerDown}
        castShadow
      >
        <boxGeometry args={[CARD_W, CARD_H, CARD_T]} />
        <mesh
          ref={sheenRef}
          geometry={HAND_SHEEN_GEO}
          material={sheenMat}
          position={[0, 0, CARD_T / 2 + 0.002]}
          visible={false}
          dispose={null}
        />
      </mesh>
    </group>
  );
}
