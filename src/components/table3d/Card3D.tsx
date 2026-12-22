import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Card } from '@/features/cao';
import type { CardBackDesign } from '@/utils/prefs';
import { ANIM } from '@/config/animation';
import { CARD_H, CARD_T, CARD_W, createGroupedBoxGeometry } from './geometry';
import { getCardBackTexture, getCardFaceTexture, getSheenTexture } from './textures';

// 3 consolidated groups: 0 = 4 edges, 1 = +y top/face-up, 2 = -y bottom/face-down (3 draw calls vs 6)
const CARD_BOX_GEO = createGroupedBoxGeometry(CARD_W, CARD_T, CARD_H, [0, 0, 1, 2, 0, 0]);
const SHEEN_GEO = new THREE.PlaneGeometry(CARD_W * 0.96, CARD_H * 0.96);

/**
 * True 3D playing card mesh with crisp front texture, Vietnamese back texture,
 * and ivory edge thickness (zero z-fighting at any angle).
 *
 * `card` may be `undefined` while face-down during DEALING (server never sends
 * unflipped opponent cards to other clients!). Once the owning player flips
 * this card (`revealNow = true` and `card` arrives), it performs a theatrical
 * 3D lift-and-flip (`rotation.z: Math.PI → 0`) in real time across all devices.
 */
export function Card3D({
  card,
  cardBack,
  origin,
  targetPos,
  targetYaw,
  dealDelayMs,
  revealNow,
  flipDelayAfterRevealMs = 0,
  golden = false,
  dim = false,
  scale = 1,
}: {
  card?: Card;
  cardBack: CardBackDesign;
  origin: [number, number, number];
  targetPos: [number, number, number];
  targetYaw: number;
  dealDelayMs: number;
  revealNow: boolean;
  flipDelayAfterRevealMs?: number;
  golden?: boolean;
  dim?: boolean;
  scale?: number;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const sheenRef = useRef<THREE.Mesh>(null);
  const mountedAt = useRef<number>(performance.now());
  const revealStartAt = useRef<number | null>(null);

  useEffect(() => {
    mountedAt.current = performance.now();
    revealStartAt.current = null;
  }, [dealDelayMs]);

  useEffect(() => {
    if (!revealNow || !card) {
      revealStartAt.current = null;
      return;
    }
    if (revealStartAt.current !== null) return;
    // Never start flipping before this card has finished flying onto the felt
    const dealDoneAt = mountedAt.current + dealDelayMs + ANIM.dealFlightMs;
    revealStartAt.current = Math.max(performance.now(), dealDoneAt) + flipDelayAfterRevealMs;
  }, [revealNow, card, dealDelayMs, flipDelayAfterRevealMs]);

  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);
  const faceTex = useMemo(() => (card ? getCardFaceTexture(card, golden) : backTex), [card, golden, backTex]);
  const sheenMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: getSheenTexture(),
        color: golden || (card && ['A', 'J', 'Q', 'K'].includes(card.rank)) ? '#ffe082' : '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [golden, card],
  );

  useEffect(() => {
    return () => {
      sheenMat.dispose();
    };
  }, [sheenMat]);

  // BoxGeometry material order: [+x, -x, +y (top/face-up), -y (bottom/face-down), +z, -z]
  const materials = useMemo(() => {
    const tint = dim ? '#9a948c' : '#ffffff';
    const edge = new THREE.MeshStandardMaterial({
      color: golden ? '#e5bc5c' : '#ebe2cc',
      roughness: 0.6,
    });
    const top = new THREE.MeshStandardMaterial({
      map: faceTex,
      color: tint,
      roughness: golden ? 0.25 : 0.36,
      metalness: golden ? 0.32 : 0.04,
      emissive: golden ? new THREE.Color('#c89226') : new THREE.Color('#000000'),
      emissiveIntensity: golden ? 0.22 : 0,
    });
    const bottom = new THREE.MeshStandardMaterial({
      map: backTex,
      color: tint,
      roughness: 0.42,
    });
    return [edge, top, bottom];
  }, [faceTex, backTex, golden, dim]);

  useEffect(() => {
    return () => {
      new Set(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(() => {
    const m = meshRef.current;
    if (!m) return;
    const now = performance.now();
    const elapsed = now - mountedAt.current;

    // 1. Waiting inside the DeckShoe before this card's deal slot
    if (elapsed < dealDelayMs) {
      m.visible = false;
      return;
    }
    m.visible = true;

    // 2. Parabolic 3D whip-deal flight from DeckShoe → seat slot (face-down: rotZ = Math.PI)
    const flightElapsed = elapsed - dealDelayMs;
    if (flightElapsed < ANIM.dealFlightMs) {
      const t = flightElapsed / ANIM.dealFlightMs;
      const e = 1 - Math.pow(1 - t, 3);
      const x = THREE.MathUtils.lerp(origin[0], targetPos[0], e);
      const z = THREE.MathUtils.lerp(origin[2], targetPos[2], e);
      const arcY = Math.sin(t * Math.PI) * 0.34;
      const y = THREE.MathUtils.lerp(origin[1] + 0.06, targetPos[1], e) + arcY;
      m.position.set(x, y, z);
      m.rotation.set(Math.sin(t * Math.PI) * 0.14, targetYaw + (1 - e) * 1.1, Math.PI);
      return;
    }

    // 3. Resting face-down on the felt until this card is flipped by its owner
    const flipAt = revealStartAt.current;
    if (flipAt === null || now < flipAt) {
      m.position.set(targetPos[0], targetPos[1], targetPos[2]);
      m.rotation.set(0, targetYaw, Math.PI);
      return;
    }

    // 4. Theatrical 3D lift-and-flip (face-down Math.PI → face-up 0)
    const flipElapsed = now - flipAt;
    if (sheenRef.current) {
      const sheenStart = ANIM.flipMs * 0.45;
      const sheenAge = flipElapsed - sheenStart;
      if (sheenAge >= 0 && sheenAge < ANIM.sheenMs) {
        const sp = sheenAge / ANIM.sheenMs;
        sheenMat.opacity = Math.sin(sp * Math.PI) * (golden ? 0.9 : 0.65);
        sheenRef.current.visible = true;
      } else {
        sheenMat.opacity = 0;
        sheenRef.current.visible = false;
      }
    }
    if (flipElapsed < ANIM.flipMs) {
      const t = flipElapsed / ANIM.flipMs;
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const liftY = Math.sin(t * Math.PI) * 0.24;
      m.position.set(targetPos[0], targetPos[1] + liftY, targetPos[2]);
      m.rotation.set(Math.sin(t * Math.PI) * 0.16, targetYaw, Math.PI * (1 - e));
      return;
    }

    // 5. Crisp landing settle bounce (180ms) so cards feel weighty on the felt
    const settleElapsed = flipElapsed - ANIM.flipMs;
    const baseY = targetPos[1] + (golden ? 0.012 : 0);
    if (settleElapsed < 180) {
      const s = settleElapsed / 180;
      const decay = Math.exp(-s * 5.5);
      const bounceY = decay * Math.abs(Math.sin(s * Math.PI * 2.5)) * 0.022;
      const tiltX = decay * Math.sin(s * Math.PI * 2.5) * 0.06;
      m.position.set(targetPos[0], baseY + bounceY, targetPos[2]);
      m.rotation.set(tiltX, targetYaw, 0);
      return;
    }

    // 6. Landed face-up (subtle golden hover if Cào 9 / Ba Tiên)
    m.position.set(targetPos[0], baseY, targetPos[2]);
    m.rotation.set(0, targetYaw, 0);
  });

  return (
    <mesh ref={meshRef} geometry={CARD_BOX_GEO} visible={false} material={materials} scale={scale} receiveShadow dispose={null}>
      <mesh
        ref={sheenRef}
        geometry={SHEEN_GEO}
        material={sheenMat}
        position={[0, CARD_T / 2 + 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      />
    </mesh>
  );
}
