import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ANIM } from '@/config/animation';
import type { CardBackDesign } from '@/utils/prefs';
import { CARD_H, CARD_T, CARD_W } from './geometry';
import { getCardBackTexture } from './textures';

export interface SweepCardSpec {
  pos: [number, number, number];
  yaw: number;
  scale: number;
}

const SWEEP_CARD_GEO = new THREE.BoxGeometry(CARD_W, CARD_T, CARD_H);

/**
 * Transient sweep-back animation rendered when transitioning out of REVEAL into
 * BETTING or LOBBY so dealt cards glide back into the deck instead of popping out.
 */
export function SweepingCards3D({
  cards,
  deckPos,
  cardBack,
}: {
  cards: SweepCardSpec[];
  deckPos: [number, number, number];
  cardBack: CardBackDesign;
}) {
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const startAt = useRef(performance.now());
  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);

  const material = useMemo(() => {
    return new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 });
  }, [backTex]);

  useEffect(() => {
    startAt.current = performance.now();
  }, [cards]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame(() => {
    const elapsed = performance.now() - startAt.current;
    cards.forEach((spec, idx) => {
      const m = meshRefs.current[idx];
      if (!m) return;
      const delay = (idx % 6) * 24;
      const t = Math.max(0, Math.min(1, (elapsed - delay) / ANIM.cardSweepMs));
      const e = t * t * (3 - 2 * t);
      const lift = Math.sin(t * Math.PI) * 0.2;
      m.position.set(
        THREE.MathUtils.lerp(spec.pos[0], deckPos[0], e),
        THREE.MathUtils.lerp(spec.pos[1], deckPos[1] + 0.06, e) + lift,
        THREE.MathUtils.lerp(spec.pos[2], deckPos[2], e),
      );
      m.rotation.set(0, THREE.MathUtils.lerp(spec.yaw, 0, e), Math.PI);
      m.scale.setScalar(spec.scale * (1 - e * 0.18));
      m.visible = t < 0.99;
    });
  });

  if (cards.length === 0) return null;

  return (
    <group>
      {cards.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={SWEEP_CARD_GEO}
          material={material}
          castShadow
          dispose={null}
        />
      ))}
    </group>
  );
}
