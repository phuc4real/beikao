import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ANIM } from '@/config/animation';
import type { CardBackDesign } from '@/utils/prefs';
import { CARD_H, CARD_W, createGroupedBoxGeometry } from './geometry';
import { getCardBackTexture } from './textures';

const WAFER_COUNT = 6;
// Consolidate 5 edge faces into group 0 and top card-back into group 1 (2 draw calls instead of 6!)
const WAFER_GEO = createGroupedBoxGeometry(CARD_W, 0.009, CARD_H, [0, 0, 1, 0, 0, 0]);
const TOP_CARD_GEO = createGroupedBoxGeometry(CARD_W, 0.006, CARD_H, [0, 0, 1, 0, 0, 0]);

/**
 * Physical 3D stacked 52-card deck resting on the green felt.
 * - Plays a 2-beat multi-layer 3D riffle-shuffle whenever a new round opens (`BETTING`).
 * - Rotates and kicks the top card toward each seat's direction during `DEALING`.
 */
export function DeckShoe3D({
  position,
  phase,
  roundNumber,
  playerCount,
  cardBack,
  dealTargets,
}: {
  position: [number, number, number];
  phase: 'BETTING' | 'DEALING' | 'REVEAL';
  roundNumber: number;
  playerCount: number;
  cardBack: CardBackDesign;
  dealTargets?: Array<[number, number, number]>;
}) {
  const backTex = useMemo(() => getCardBackTexture(cardBack), [cardBack]);
  const waferRefs = useRef<Array<THREE.Mesh | null>>([]);
  const topRef = useRef<THREE.Mesh>(null);
  const startAt = useRef<number>(0);

  const deckMaterials = useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: '#ece3cd', roughness: 0.72 });
    const top = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.42 });
    return [edge, top];
  }, [backTex]);

  useEffect(() => {
    return () => {
      new Set(deckMaterials).forEach((m) => m.dispose());
    };
  }, [deckMaterials]);

  useEffect(() => {
    startAt.current = performance.now();
  }, [phase, roundNumber]);

  // Exact card-launch window (3 cards × playerCount × dealStepMs) so the top card
  // kicks out in 1:1 lockstep with Card3D flights and stops cleanly on the final card.
  const launchDuration = 3 * Math.max(1, playerCount) * ANIM.dealStepMs;

  useFrame(() => {
    const elapsed = performance.now() - startAt.current;

    if (phase === 'BETTING' && elapsed < ANIM.shuffleMs) {
      // 2-beat multi-layer riffle shuffle: split → interleaved ripple → pat neatly
      const p = elapsed / ANIM.shuffleMs;
      const splitEnv = p < 0.72 ? Math.sin((p / 0.72) * Math.PI) : 0;
      const settleTap = p >= 0.72 ? Math.sin(((p - 0.72) / 0.28) * Math.PI) * 0.028 : 0;

      for (let i = 0; i < WAFER_COUNT; i++) {
        const mesh = waferRefs.current[i];
        if (!mesh) continue;
        const isLeft = i % 2 === 0;
        const side = isLeft ? -1 : 1;
        const layerDelay = Math.floor(i / 2) * 0.08;
        const localP = Math.max(0, Math.min(1, (p - layerDelay) / 0.65));
        const riffleLift = Math.sin(localP * Math.PI) * (0.04 + (WAFER_COUNT - i) * 0.014);
        const spreadX = side * splitEnv * (0.24 + Math.floor(i / 2) * 0.025);
        const tiltZ = -side * splitEnv * 0.22;

        mesh.position.set(spreadX, 0.008 + i * 0.01 + riffleLift + settleTap, 0);
        mesh.rotation.set(0, 0, tiltZ);
      }
      if (topRef.current) topRef.current.visible = false;
      return;
    }

    for (let i = 0; i < WAFER_COUNT; i++) {
      const mesh = waferRefs.current[i];
      if (!mesh) continue;
      mesh.position.set(0, 0.008 + i * 0.01, 0);
      mesh.rotation.set(0, 0, 0);
    }

    if (topRef.current) {
      if (phase === 'DEALING' && elapsed < launchDuration) {
        topRef.current.visible = true;
        const stepMs = ANIM.dealStepMs;
        const step = Math.floor(elapsed / stepMs);
        const cycle = (elapsed % stepMs) / stepMs;
        let dirX = 0.6;
        let dirZ = 0.8;
        if (dealTargets && dealTargets.length > 0) {
          const target = dealTargets[step % dealTargets.length]!;
          const dx = target[0] - position[0];
          const dz = target[2] - position[2];
          const len = Math.hypot(dx, dz) || 1;
          dirX = dx / len;
          dirZ = dz / len;
        }
        const slide = cycle * 0.22;
        topRef.current.position.set(dirX * slide, 0.068 + Math.sin(cycle * Math.PI) * 0.04, dirZ * slide);
        topRef.current.rotation.y = Math.atan2(dirX, dirZ) + cycle * 0.2;
      } else {
        topRef.current.visible = false;
      }
    }
  });

  return (
    <group position={position} rotation={[0, -0.06, 0]}>
      {Array.from({ length: WAFER_COUNT }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            waferRefs.current[i] = el;
          }}
          geometry={WAFER_GEO}
          position={[0, 0.008 + i * 0.01, 0]}
          material={deckMaterials}
          castShadow={i === WAFER_COUNT - 1}
          receiveShadow={i === WAFER_COUNT - 1}
          dispose={null}
        />
      ))}
      <mesh
        ref={topRef}
        geometry={TOP_CARD_GEO}
        visible={false}
        material={deckMaterials}
        dispose={null}
      />
    </group>
  );
}
