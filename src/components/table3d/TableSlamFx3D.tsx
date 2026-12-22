import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface TableSlam3DEvent {
  id: number;
  origin: [number, number, number];
  slammerId: string;
}

const RING_GEO = new THREE.RingGeometry(0.42, 0.56, 36);
const RING2_GEO = new THREE.RingGeometry(0.38, 0.48, 32);
const FLASH_GEO = new THREE.CircleGeometry(0.55, 24);
const SPARK_COUNT = 22;
const SLAM_FX_DURATION_MS = 780;

let sharedSparkTex: THREE.CanvasTexture | null = null;
function getSparkTexture(): THREE.CanvasTexture | null {
  if (sharedSparkTex) return sharedSparkTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255, 250, 220, 1)');
  grad.addColorStop(0.42, 'rgba(255, 206, 102, 0.72)');
  grad.addColorStop(1, 'rgba(220, 92, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  sharedSparkTex = new THREE.CanvasTexture(c);
  return sharedSparkTex;
}

/**
 * Lightweight 3D table-slam impact VFX centered at the slammer's edge of the felt:
 * - Twin expanding golden + crimson shockwave rings racing across the baize
 * - Warm radial impact flash disc (additive, zero extra PBR lights)
 * - Ballistic fountain of 22 golden dust/spark motes
 */
export function TableSlamFx3D({ slam }: { slam: TableSlam3DEvent | null }) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Mesh>(null);
  const pointsRef = useRef<THREE.Points>(null);
  const startAtRef = useRef<number | null>(null);
  const lastIdRef = useRef<number | null>(null);

  const { ring1Mat, ring2Mat, flashMat, sparkGeo, sparkMat, sparkVel } = useMemo(() => {
    const r1 = new THREE.MeshBasicMaterial({
      color: '#ffe38c',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const r2 = new THREE.MeshBasicMaterial({
      color: '#e84134',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const fl = new THREE.MeshBasicMaterial({
      color: '#ffdf92',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const positions = new Float32Array(SPARK_COUNT * 3);
    const velocities: Array<[number, number, number]> = [];
    for (let i = 0; i < SPARK_COUNT; i++) {
      const a = (i / SPARK_COUNT) * Math.PI * 2 + (i % 3) * 0.14;
      const speed = 1.45 + ((i * 37) % 10) * 0.16;
      const lift = 1.15 + ((i * 53) % 10) * 0.14;
      velocities.push([Math.cos(a) * speed, lift, Math.sin(a) * speed]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = getSparkTexture();
    const sm = new THREE.PointsMaterial({
      size: 0.16,
      map: tex ?? undefined,
      color: '#ffe08a',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return { ring1Mat: r1, ring2Mat: r2, flashMat: fl, sparkGeo: geo, sparkMat: sm, sparkVel: velocities };
  }, []);

  useEffect(() => {
    return () => {
      ring1Mat.dispose();
      ring2Mat.dispose();
      flashMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
    };
  }, [ring1Mat, ring2Mat, flashMat, sparkGeo, sparkMat]);

  useEffect(() => {
    if (slam && slam.id !== lastIdRef.current) {
      lastIdRef.current = slam.id;
      startAtRef.current = performance.now();
    }
  }, [slam]);

  useFrame(() => {
    const startAt = startAtRef.current;
    if (startAt === null) return;
    const elapsed = performance.now() - startAt;
    const active = elapsed >= 0 && elapsed < SLAM_FX_DURATION_MS;

    if (!active) {
      if (ring1Ref.current) ring1Ref.current.visible = false;
      if (ring2Ref.current) ring2Ref.current.visible = false;
      if (flashRef.current) flashRef.current.visible = false;
      if (pointsRef.current) pointsRef.current.visible = false;
      startAtRef.current = null;
      return;
    }

    const t = elapsed / SLAM_FX_DURATION_MS; // 0..1
    const s = elapsed / 1000;

    // 1. Primary golden shockwave ring
    if (ring1Ref.current) {
      const p = Math.min(1, elapsed / 560);
      const ease = 1 - Math.pow(1 - p, 3);
      ring1Ref.current.visible = p < 1;
      ring1Ref.current.scale.setScalar(0.32 + ease * 3.25);
      ring1Mat.opacity = (1 - p) * (1 - p) * 0.92;
    }

    // 2. Secondary crimson pressure wave (55ms stagger)
    if (ring2Ref.current) {
      const e2 = elapsed - 55;
      if (e2 > 0 && e2 < 620) {
        const p2 = e2 / 620;
        const ease2 = 1 - Math.pow(1 - p2, 2.6);
        ring2Ref.current.visible = true;
        ring2Ref.current.scale.setScalar(0.26 + ease2 * 2.75);
        ring2Mat.opacity = (1 - p2) * (1 - p2) * 0.78;
      } else {
        ring2Ref.current.visible = false;
      }
    }

    // 3. Sharp radial impact flash right at fist-strike point
    if (flashRef.current) {
      const pf = Math.min(1, elapsed / 240);
      flashRef.current.visible = pf < 1;
      flashRef.current.scale.setScalar(0.45 + pf * 1.45);
      flashMat.opacity = Math.pow(1 - pf, 2.2) * 0.85;
    }

    // 4. Ballistic fountain of golden sparks/dust motes
    if (pointsRef.current) {
      pointsRef.current.visible = true;
      const posAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const drag = 1 - Math.exp(-s * 3.4);
      const gravity = 4.6;
      for (let i = 0; i < SPARK_COUNT; i++) {
        const [vx, vy, vz] = sparkVel[i]!;
        const x = vx * drag * 0.52;
        const z = vz * drag * 0.52;
        const y = Math.max(0.015, vy * s - 0.5 * gravity * s * s);
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
      sparkMat.opacity = Math.max(0, 1 - Math.pow(t, 1.4)) * 0.95;
    }
  });

  if (!slam) return null;

  return (
    <group position={[slam.origin[0], 0.016, slam.origin[2]]}>
      <mesh
        ref={ring1Ref}
        geometry={RING_GEO}
        material={ring1Mat}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      />
      <mesh
        ref={ring2Ref}
        geometry={RING2_GEO}
        material={ring2Mat}
        position={[0, 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      />
      <mesh
        ref={flashRef}
        geometry={FLASH_GEO}
        material={flashMat}
        position={[0, 0.004, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        dispose={null}
      />
      <points
        ref={pointsRef}
        geometry={sparkGeo}
        material={sparkMat}
        visible={false}
        dispose={null}
      />
    </group>
  );
}
