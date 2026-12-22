import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SalonDrama } from '@/components/Stage';
import { getMahoganyWoodTexture } from './textures';
import { getCachedMaterial, getCharacterGeometries } from './characterAssets';

// Shared module-scope geometries & materials so static salon props incur zero churn
const PILASTER_GEO = new THREE.BoxGeometry(0.32, 5.8, 0.16);
const PILASTER_TRIM_GEO = new THREE.BoxGeometry(0.04, 5.5, 0.02);
const SCONCE_GLOW_GEO = new THREE.BoxGeometry(0.16, 0.44, 0.1);
const SCONCE_CAP_GEO = new THREE.BoxGeometry(0.24, 0.06, 0.14);
const STANCHION_BASE_GEO = new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10);
const STANCHION_POST_GEO = new THREE.CylinderGeometry(0.028, 0.032, 0.94, 8);
const STANCHION_FINIAL_GEO = new THREE.SphereGeometry(0.062, 10, 8);
const PALM_POT_GEO = new THREE.CylinderGeometry(0.34, 0.24, 0.64, 10);
const PALM_RIM_GEO = new THREE.CylinderGeometry(0.37, 0.35, 0.07, 10);
const PALM_TRUNK_GEO = new THREE.CylinderGeometry(0.06, 0.1, 1.7, 6);
const PALM_FROND_GEO = new THREE.BoxGeometry(1.35, 0.03, 0.26);

const PILASTER_MAT = new THREE.MeshStandardMaterial({ color: '#30100c', roughness: 0.6 });
const BRASS_MAT = new THREE.MeshStandardMaterial({ color: '#d4ab55', roughness: 0.3, metalness: 0.78 });
const BRASS_DARK_MAT = new THREE.MeshStandardMaterial({ color: '#b88c36', roughness: 0.3, metalness: 0.8 });
const SCONCE_GLOW_MAT = new THREE.MeshBasicMaterial({ color: '#fff3c4' });
const ROPE_MAT = new THREE.MeshStandardMaterial({ color: '#87131e', roughness: 0.78 });
const MULLION_MAT = new THREE.MeshStandardMaterial({ color: '#2a0c0a', roughness: 0.7 });
const CARPET_MAT = new THREE.MeshStandardMaterial({ color: '#4f0d14', roughness: 0.92 });
const PALM_POT_MAT = new THREE.MeshStandardMaterial({ color: '#2a110d', roughness: 0.65 });
const PALM_TRUNK_MAT = new THREE.MeshStandardMaterial({ color: '#3c2618', roughness: 0.9 });
const PALM_FROND_MAT = new THREE.MeshStandardMaterial({ color: '#182a13', roughness: 0.85 });

const SPEC_SHIRT_MAT = new THREE.MeshStandardMaterial({ color: '#f3ede0', roughness: 0.52 });
const SPEC_BOW_MAT = new THREE.MeshStandardMaterial({ color: '#140c0d', roughness: 0.45 });
const SPEC_SKIN_MAT = new THREE.MeshStandardMaterial({ color: '#cfa17f', roughness: 0.58 });
const SPEC_HAIR_DARK_MAT = new THREE.MeshStandardMaterial({ color: '#1a1311', roughness: 0.36, metalness: 0.12 });
const SPEC_HAIR_WARM_MAT = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.42, metalness: 0.1 });
const SPEC_HAT_MAT = new THREE.MeshStandardMaterial({ color: '#1d191b', roughness: 0.78 });
const SPEC_GOLD_MAT = new THREE.MeshStandardMaterial({ color: '#e8c46a', metalness: 0.82, roughness: 0.25 });

interface SpectatorSpec {
  x: number;
  z: number;
  yaw: number;
  suit: string;
  gown: boolean;
  hat: boolean;
  h: number;
}

// 4 well-framed VIP spectators flanking the rear sunburst window (lightweight for office laptops)
const SPECTATORS: readonly SpectatorSpec[] = [
  { x: -3.25, z: -4.15, yaw: 0.52, suit: '#191618', gown: false, hat: true, h: 1.03 },
  { x: -1.45, z: -4.42, yaw: 0.18, suit: '#dfd6c5', gown: true, hat: false, h: 0.98 },
  { x: 1.45, z: -4.42, yaw: -0.18, suit: '#75151d', gown: true, hat: false, h: 0.97 },
  { x: 3.25, z: -4.15, yaw: -0.52, suit: '#d8ceb9', gown: false, hat: false, h: 1.03 },
];

const PILASTER_XS = [-5.2, -3.4, -1.9, 1.9, 3.4, 5.2] as const;
const SCONCE_XS = [-4.3, -2.65, 2.65, 4.3] as const;
const MULLION_DEGS = [-70, -45, -20, 0, 20, 45, 70] as const;

/**
 * 1930s Art Deco Grand Gambling Salon in real 3D:
 * - Mahogany wood-paneled hall & plank floor with crimson VIP carpet
 * - Glowing arched sunburst fanlight window on the rear wall + warm sconces
 * - Potted tropical palms in the rear corners
 * - Brass stanchions connected by draped crimson velvet ropes
 * - 4 lightweight merged 1930s formalwear spectators animated in one useFrame
 * - Dramatic 3D reveal VFX: golden vertical light beams or crimson speed-lines
 */
export function SalonRoom3D({ drama }: { drama: SalonDrama }) {
  const floorTex = useMemo(() => getMahoganyWoodTexture(8, 8), []);
  const wallTex = useMemo(() => getMahoganyWoodTexture(6, 3), []);

  // Curved crimson velvet rope geometries slung between brass stanchion posts
  const ropeSegments = useMemo(() => {
    const posts: Array<[number, number]> = [
      [-4.6, 1.4],
      [-4.6, -1.6],
      [-3.9, -3.5],
      [-1.7, -3.8],
      [1.7, -3.8],
      [3.9, -3.5],
      [4.6, -1.6],
      [4.6, 1.4],
    ];
    const segs: THREE.TubeGeometry[] = [];
    for (let i = 0; i < posts.length - 1; i++) {
      const [x1, z1] = posts[i]!;
      const [x2, z2] = posts[i + 1]!;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x1, -0.2, z1),
        new THREE.Vector3((x1 + x2) / 2, -0.42, (z1 + z2) / 2),
        new THREE.Vector3(x2, -0.2, z2),
      ]);
      segs.push(new THREE.TubeGeometry(curve, 10, 0.032, 6, false));
    }
    return { posts, segs };
  }, []);

  useEffect(() => {
    return () => {
      ropeSegments.segs.forEach((g) => g.dispose());
    };
  }, [ropeSegments]);

  return (
    <group>
      {/* Mahogany plank floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.15, -0.4]}>
        <planeGeometry args={[16, 14]} />
        <meshStandardMaterial map={floorTex} roughness={0.62} metalness={0.08} />
      </mesh>

      {/* Crimson VIP carpet beneath the table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.142, 0]} material={CARPET_MAT}>
        <planeGeometry args={[6.6, 5.2]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.14, 0]} material={BRASS_MAT}>
        <ringGeometry args={[3.1, 3.22, 4]} />
      </mesh>

      {/* Rear & side mahogany paneled walls */}
      <mesh position={[0, 1.8, -5.8]}>
        <planeGeometry args={[16, 6.4]} />
        <meshStandardMaterial map={wallTex} color="#4e1d16" roughness={0.78} />
      </mesh>
      <mesh position={[-6.8, 1.8, -0.5]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[12, 6.4]} />
        <meshStandardMaterial map={wallTex} color="#421712" roughness={0.8} />
      </mesh>
      <mesh position={[6.8, 1.8, -0.5]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[12, 6.4]} />
        <meshStandardMaterial map={wallTex} color="#421712" roughness={0.8} />
      </mesh>

      {/* Art Deco vertical wood pilasters with brass trim on rear wall */}
      {PILASTER_XS.map((x) => (
        <group key={x} position={[x, 1.6, -5.68]}>
          <mesh geometry={PILASTER_GEO} material={PILASTER_MAT} dispose={null} />
          <mesh geometry={PILASTER_TRIM_GEO} material={BRASS_MAT} position={[0, 0, 0.085]} dispose={null} />
        </group>
      ))}

      {/* Glowing Arched Art Deco Sunburst Fanlight Window */}
      <group position={[0, 1.45, -5.68]}>
        <mesh>
          <circleGeometry args={[1.65, 24, 0, Math.PI]} />
          <meshBasicMaterial color="#ffefc0" transparent opacity={0.82} />
        </mesh>
        <mesh position={[0, 0, 0.02]} material={BRASS_MAT}>
          <ringGeometry args={[1.58, 1.72, 24, 1, 0, Math.PI]} />
        </mesh>
        {MULLION_DEGS.map((deg) => (
          <mesh key={deg} position={[0, 0, 0.03]} rotation={[0, 0, (deg * Math.PI) / 180]} material={MULLION_MAT}>
            <boxGeometry args={[0.045, 1.66, 0.03]} />
          </mesh>
        ))}
        <mesh position={[0, -0.02, 0.04]} material={BRASS_MAT}>
          <boxGeometry args={[3.5, 0.1, 0.12]} />
        </mesh>
      </group>

      {/* Warm Art Deco wall sconces */}
      {SCONCE_XS.map((x) => (
        <group key={x} position={[x, 1.9, -5.62]}>
          <mesh geometry={SCONCE_GLOW_GEO} material={SCONCE_GLOW_MAT} dispose={null} />
          <mesh geometry={SCONCE_CAP_GEO} material={BRASS_MAT} position={[0, 0.24, 0.01]} dispose={null} />
          <mesh geometry={SCONCE_CAP_GEO} material={BRASS_MAT} position={[0, -0.24, 0.01]} dispose={null} />
        </group>
      ))}

      {/* Potted Tropical Palms in rear left & right corners */}
      <PalmTree3D position={[-5.3, -1.15, -4.7]} />
      <PalmTree3D position={[5.3, -1.15, -4.7]} />

      {/* VIP Brass Stanchions + Crimson Velvet Ropes */}
      {ropeSegments.posts.map(([x, z], idx) => (
        <group key={idx} position={[x, -1.15, z]}>
          <mesh geometry={STANCHION_BASE_GEO} material={BRASS_DARK_MAT} position={[0, 0.03, 0]} dispose={null} />
          <mesh geometry={STANCHION_POST_GEO} material={BRASS_MAT} position={[0, 0.5, 0]} dispose={null} />
          <mesh geometry={STANCHION_FINIAL_GEO} material={BRASS_MAT} position={[0, 1.0, 0]} dispose={null} />
        </group>
      ))}
      {ropeSegments.segs.map((geo, idx) => (
        <mesh key={idx} geometry={geo} material={ROPE_MAT} dispose={null} />
      ))}

      {/* Lightweight 1930s VIP Spectators behind the ropes (4 figures, 1 shared useFrame) */}
      <SpectatorCrowd3D />

      {/* Stepped Art Deco Overhead Chandelier */}
      <Chandelier3D />

      {/* Warm floating gold dust motes in the sunburst light shafts */}
      <GoldDust3D />

      {/* Theatrical Full-Room 3D Drama VFX (Gold Beams / Crimson Speed-Lines) */}
      <DramaBeams3D drama={drama} />
    </group>
  );
}

function Chandelier3D() {
  return (
    <group position={[0, 3.35, -0.1]}>
      <mesh position={[0, 0.65, 0]} material={BRASS_MAT}>
        <cylinderGeometry args={[0.03, 0.03, 1.3, 8]} />
      </mesh>
      <mesh position={[0, 0.12, 0]} material={BRASS_MAT}>
        <cylinderGeometry args={[0.58, 0.42, 0.14, 14]} />
      </mesh>
      <mesh position={[0, 0.0, 0]}>
        <cylinderGeometry args={[0.42, 0.28, 0.14, 14]} />
        <meshBasicMaterial color="#fff1c4" transparent opacity={0.92} />
      </mesh>
      <mesh position={[0, -0.1, 0]} material={BRASS_MAT}>
        <cylinderGeometry args={[0.24, 0.12, 0.1, 12]} />
      </mesh>
    </group>
  );
}

function GoldDust3D() {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    const count = 44;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 43758.5453;
      const s3 = Math.sin(i * 39.425) * 43758.5453;
      positions[i * 3] = ((s1 - Math.floor(s1)) - 0.5) * 7.2;
      positions[i * 3 + 1] = (s2 - Math.floor(s2)) * 3.1 + 0.15;
      positions[i * 3 + 2] = ((s3 - Math.floor(s3)) - 0.5) * 6.0 - 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255, 240, 186, 0.95)');
      grad.addColorStop(0.5, 'rgba(232, 188, 92, 0.35)');
      grad.addColorStop(1, 'rgba(232, 188, 92, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.PointsMaterial({
      size: 0.085,
      map: tex,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return { geometry: geo, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    if (!pointsRef.current) return;
    const t = clock.elapsedTime;
    pointsRef.current.rotation.y = Math.sin(t * 0.06) * 0.06;
    pointsRef.current.position.y = Math.sin(t * 0.25) * 0.08;
  });

  return <points ref={pointsRef} geometry={geometry} material={material} dispose={null} />;
}

const PALM_FRONDS = [0, 1, 2, 3, 4, 5] as const;

function PalmTree3D({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh geometry={PALM_POT_GEO} material={PALM_POT_MAT} position={[0, 0.32, 0]} dispose={null} />
      <mesh geometry={PALM_RIM_GEO} material={BRASS_MAT} position={[0, 0.64, 0]} dispose={null} />
      <mesh geometry={PALM_TRUNK_GEO} material={PALM_TRUNK_MAT} position={[0, 1.4, 0]} dispose={null} />
      {PALM_FRONDS.map((i) => {
        const a = (i / PALM_FRONDS.length) * Math.PI * 2;
        return (
          <group key={i} position={[0, 2.25, 0]} rotation={[0, a, 0]}>
            <mesh
              geometry={PALM_FROND_GEO}
              material={PALM_FROND_MAT}
              position={[0.62, 0.18, 0]}
              rotation={[0, 0, -0.55]}
              dispose={null}
            />
          </group>
        );
      })}
    </group>
  );
}

/**
 * 4 pre-merged background VIP spectators driven by a single lightweight useFrame.
 */
function SpectatorCrowd3D() {
  const geos = useMemo(() => getCharacterGeometries(), []);
  const bodyRefs = useRef<Array<THREE.Group | null>>([]);
  const headRefs = useRef<Array<THREE.Group | null>>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < SPECTATORS.length; i++) {
      const phase = i * 1.3;
      const b = bodyRefs.current[i];
      if (b) b.rotation.z = Math.sin(t * 0.8 + phase) * 0.013;
      const h = headRefs.current[i];
      if (h) h.rotation.y = Math.sin(t * 0.42 + phase * 1.5) * 0.11;
    }
  });

  return (
    <group>
      {SPECTATORS.map((sp, i) => {
        const suitMat = getCachedMaterial(
          `spec-suit-${sp.suit}-${sp.gown ? 'g' : 'm'}`,
          () =>
            new THREE.MeshStandardMaterial({
              color: sp.suit,
              roughness: sp.gown ? 0.45 : 0.76,
              metalness: sp.gown ? 0.12 : 0.04,
            }),
        );
        return (
          <group
            key={i}
            ref={(el) => {
              bodyRefs.current[i] = el;
            }}
            position={[sp.x, -1.15, sp.z]}
            rotation={[0, sp.yaw, 0]}
            scale={sp.h}
          >
            {sp.gown ? (
              <>
                <mesh geometry={geos.specGownMerged} material={suitMat} dispose={null} />
                <mesh geometry={geos.specFemaleSkinBody} material={SPEC_SKIN_MAT} dispose={null} />
                <mesh geometry={geos.specFemaleJewelry} material={SPEC_GOLD_MAT} dispose={null} />
              </>
            ) : (
              <>
                <mesh geometry={geos.specSuitMerged} material={suitMat} dispose={null} />
                <mesh geometry={geos.specMaleShirt} material={SPEC_SHIRT_MAT} dispose={null} />
                <mesh geometry={geos.specMaleBow} material={SPEC_BOW_MAT} dispose={null} />
                <mesh geometry={geos.specMaleNeck} material={SPEC_SKIN_MAT} dispose={null} />
              </>
            )}

            <group
              ref={(el) => {
                headRefs.current[i] = el;
              }}
              position={[0, 1.71, 0.015]}
              scale={0.80}
            >
              <mesh
                geometry={sp.gown ? geos.specHeadFemale : geos.specHeadMale}
                material={SPEC_SKIN_MAT}
                dispose={null}
              />
              <mesh
                geometry={sp.gown ? geos.specHairFemale : geos.specHairMale}
                material={sp.gown && i % 2 === 0 ? SPEC_HAIR_WARM_MAT : SPEC_HAIR_DARK_MAT}
                position={sp.gown ? [0, 0, 0] : [0, 0.004, -0.004]}
                dispose={null}
              />
              {sp.hat && (
                <group position={[0, 0.125, -0.006]} rotation={[-0.06, 0, 0.04]}>
                  <mesh geometry={geos.fedoraFeltMerged} material={SPEC_HAT_MAT} dispose={null} />
                  <mesh geometry={geos.fedoraBand} material={SPEC_GOLD_MAT} dispose={null} />
                </group>
              )}
            </group>
          </group>
        );
      })}
    </group>
  );
}

const DRAMA_BEAM_XS = [-4.2, -2.8, -1.5, -0.4, 0.6, 1.7, 2.9, 4.2] as const;

function DramaBeams3D({ drama }: { drama: SalonDrama }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.08;
  });

  if (drama === 'none') return null;

  const isCrimson = drama === 'crimson-burst';
  const beamColor = isCrimson ? '#e62229' : '#ffe680';

  return (
    <group ref={groupRef}>
      {DRAMA_BEAM_XS.map((x, i) => (
        <mesh key={i} position={[x, 1.6, -4.9]} rotation={[0, 0, isCrimson ? (i % 2 === 0 ? 0.04 : -0.04) : 0]}>
          <planeGeometry args={[isCrimson ? 0.34 : 0.48, 6.2]} />
          <meshBasicMaterial
            color={beamColor}
            transparent
            opacity={isCrimson ? 0.46 : 0.36}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
