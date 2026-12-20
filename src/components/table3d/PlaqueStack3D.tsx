import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { ANIM } from '@/config/animation';
import { formatChips } from '@/utils/money';

const BRICK_H = 0.032;
const COL_SPACING = 0.31;
const BRICK_GEO = new THREE.BoxGeometry(0.27, BRICK_H, 0.17);
const SEAM_GEO = new THREE.BoxGeometry(0.274, 0.004, 0.174);
const IVORY_BRICK_MAT = new THREE.MeshStandardMaterial({ color: '#f4ece0', roughness: 0.45, metalness: 0.05 });
const ONYX_BRICK_MAT = new THREE.MeshStandardMaterial({ color: '#1a181c', roughness: 0.32, metalness: 0.25 });
const IVORY_SEAM_MAT = new THREE.MeshStandardMaterial({ color: '#1b1412', roughness: 0.6 });
const ONYX_SEAM_MAT = new THREE.MeshStandardMaterial({ color: '#d9c598', roughness: 0.6 });

interface BrickPlacement {
  x: number;
  y: number;
  z: number;
}

function InstancedBricks({
  placements,
  geometry,
  material,
  yOffset = 0,
  castShadow = false,
  receiveShadow = false,
}: {
  placements: BrickPlacement[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  yOffset?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    placements.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + yOffset, p.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements, yOffset]);

  if (placements.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, placements.length]}
      dispose={null}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}

/**
 * 3D Towering Rectangular Casino Plaque Stack (inspired by *The Poker Saint*).
 * Supports optional `slideTo` so losing stakes glide smoothly to the winner at REVEAL.
 */
export function PlaqueStack3D({
  position,
  amount,
  onyx = false,
  columns = 1,
  scale = 1,
  slideTo = null,
  slideDelayMs = ANIM.plaqueSlideDelayMs,
}: {
  position: [number, number, number];
  amount: number;
  onyx?: boolean;
  columns?: number;
  scale?: number;
  slideTo?: [number, number, number] | null;
  slideDelayMs?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const dropAt = useRef<number>(0);
  const slideStartAt = useRef<number | null>(null);

  useEffect(() => {
    dropAt.current = performance.now();
  }, [amount]);

  useEffect(() => {
    if (slideTo) {
      slideStartAt.current = performance.now() + slideDelayMs;
    } else {
      slideStartAt.current = null;
    }
  }, [slideTo, slideDelayMs]);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const now = performance.now();

    if (slideTo && slideStartAt.current !== null && now >= slideStartAt.current) {
      const t = Math.min(1, (now - slideStartAt.current) / ANIM.plaqueSlideMs);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const lift = Math.sin(t * Math.PI) * 0.14;
      g.position.set(
        THREE.MathUtils.lerp(position[0], slideTo[0], e),
        THREE.MathUtils.lerp(position[1], slideTo[1], e) + lift,
        THREE.MathUtils.lerp(position[2], slideTo[2], e),
      );
      const shrink = t > 0.85 ? 1 - ((t - 0.85) / 0.15) * 0.7 : 1;
      g.scale.setScalar(scale * shrink);
      g.visible = t < 0.99;
      return;
    }

    g.visible = true;
    g.scale.setScalar(scale);
    const elapsed = now - dropAt.current;
    if (elapsed < 300) {
      const p = elapsed / 300;
      const bounce = Math.sin(p * Math.PI) * (1 - p) * 0.16;
      g.position.set(position[0], position[1] + bounce, position[2]);
    } else {
      g.position.set(position[0], position[1], position[2]);
    }
  });

  const brickCount = amount > 0 ? Math.max(2, Math.min(10, Math.round(Math.log10(Math.max(10, amount)) * 2.4))) : 0;

  const { ivory, dark } = useMemo(() => {
    const ivoryList: BrickPlacement[] = [];
    const darkList: BrickPlacement[] = [];
    for (let c = 0; c < columns; c++) {
      const cx = (c - (columns - 1) / 2) * COL_SPACING;
      const isDark = columns > 1 ? c % 2 === 1 : onyx;
      const target = isDark ? darkList : ivoryList;
      for (let i = 0; i < brickCount; i++) {
        const jx = (((i * 17 + c * 7) % 5) - 2) * 0.003;
        const jz = (((i * 13 + c * 11) % 5) - 2) * 0.003;
        target.push({ x: cx + jx, y: BRICK_H * 0.5 + i * (BRICK_H + 0.002), z: jz });
      }
    }
    return { ivory: ivoryList, dark: darkList };
  }, [columns, onyx, brickCount]);

  if (amount <= 0) return null;

  return (
    <group ref={groupRef} position={position} scale={scale}>
      <InstancedBricks placements={ivory} geometry={BRICK_GEO} material={IVORY_BRICK_MAT} castShadow receiveShadow />
      <InstancedBricks placements={ivory} geometry={SEAM_GEO} material={IVORY_SEAM_MAT} yOffset={-BRICK_H * 0.46} />
      <InstancedBricks placements={dark} geometry={BRICK_GEO} material={ONYX_BRICK_MAT} castShadow receiveShadow />
      <InstancedBricks placements={dark} geometry={SEAM_GEO} material={ONYX_SEAM_MAT} yOffset={-BRICK_H * 0.46} />

      <Html position={[0, brickCount * (BRICK_H + 0.002) + 0.13, 0]} center distanceFactor={5.2} zIndexRange={[10, 0]}>
        <div className="pointer-events-none select-none whitespace-nowrap rounded-full border border-gold/55 bg-[#120607]/85 px-2 py-0.5 font-display text-[11px] font-extrabold text-gold-light shadow-soft">
          {formatChips(amount)}
        </div>
      </Html>
    </group>
  );
}
