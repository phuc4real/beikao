import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SalonDrama } from '@/components/Stage';
import { getMahoganyWoodTexture } from './textures';

// Shared geometries for spectators so background crowd stays cheap on GPU
const SPEC_GOWN_LEG_GEO = new THREE.CylinderGeometry(0.16, 0.26, 1.12, 10);
const SPEC_PANT_LEG_GEO = new THREE.CylinderGeometry(0.17, 0.15, 1.12, 10);
const SPEC_GOWN_TORSO_GEO = new THREE.BoxGeometry(0.34, 0.52, 0.22);
const SPEC_SUIT_TORSO_GEO = new THREE.BoxGeometry(0.44, 0.52, 0.22);
const SPEC_SHIRT_GEO = new THREE.BoxGeometry(0.12, 0.34, 0.012);
const SPEC_BOW_GEO = new THREE.BoxGeometry(0.1, 0.04, 0.02);
const SPEC_HEAD_GEO = new THREE.SphereGeometry(0.145, 12, 12);
const SPEC_HAIR_GEO = new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);

/**
 * 1930s Art Deco Grand Gambling Salon in real 3D (inspired by *The Poker Saint*):
 * - Mahogany wood-paneled hall & plank floor with crimson VIP carpet
 * - Glowing arched sunburst fanlight window on the rear wall + warm sconces
 * - Potted tropical palms in the rear corners
 * - Brass stanchions connected by draped crimson velvet ropes
 * - Stylized 1930s formalwear spectator crowd standing behind the velvet ropes
 * - Dramatic 3D reveal VFX: golden vertical light beams (Cào 9 / Win) or
 *   crimson-and-ink cinema speed-lines (Ba Tiên)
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
      segs.push(new THREE.TubeGeometry(curve, 14, 0.032, 8, false));
    }
    return { posts, segs };
  }, []);

  useEffect(() => {
    return () => {
      ropeSegments.segs.forEach((g) => g.dispose());
    };
  }, [ropeSegments]);

  // Spectator ring standing behind the VIP velvet ropes
  const spectators = useMemo(
    () => [
      { x: -4.9, z: -0.7, yaw: 1.35, suit: '#151214', gown: false, h: 1.02 },
      { x: -4.75, z: -2.2, yaw: 1.05, suit: '#dcd3c0', gown: false, h: 1.05 },
      { x: -3.5, z: -4.15, yaw: 0.58, suit: '#6e141c', gown: true, h: 0.96 },
      { x: -2.35, z: -4.35, yaw: 0.32, suit: '#191618', gown: false, h: 1.04 },
      { x: -1.15, z: -4.45, yaw: 0.14, suit: '#dfd6c5', gown: true, h: 0.98 },
      { x: 1.15, z: -4.45, yaw: -0.14, suit: '#161315', gown: false, h: 1.03 },
      { x: 2.35, z: -4.35, yaw: -0.32, suit: '#75151d', gown: true, h: 0.97 },
      { x: 3.5, z: -4.15, yaw: -0.58, suit: '#d8ceb9', gown: false, h: 1.04 },
      { x: 4.75, z: -2.2, yaw: -1.05, suit: '#171416', gown: false, h: 1.0 },
      { x: 4.9, z: -0.7, yaw: -1.35, suit: '#2c1116', gown: true, h: 0.96 },
    ],
    [],
  );

  return (
    <group>
      {/* Mahogany plank floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.15, -0.4]} receiveShadow>
        <planeGeometry args={[16, 14]} />
        <meshStandardMaterial map={floorTex} roughness={0.62} metalness={0.08} />
      </mesh>

      {/* Crimson VIP carpet beneath the table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.142, 0]} receiveShadow>
        <planeGeometry args={[6.6, 5.2]} />
        <meshStandardMaterial color="#4f0d14" roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.14, 0]}>
        <ringGeometry args={[3.1, 3.22, 4]} />
        <meshStandardMaterial color="#c99f49" roughness={0.45} metalness={0.5} />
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
      {[-5.2, -3.4, -1.9, 1.9, 3.4, 5.2].map((x) => (
        <group key={x} position={[x, 1.6, -5.68]}>
          <mesh>
            <boxGeometry args={[0.32, 5.8, 0.16]} />
            <meshStandardMaterial color="#30100c" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0, 0.085]}>
            <boxGeometry args={[0.04, 5.5, 0.02]} />
            <meshStandardMaterial color="#d4ab55" roughness={0.35} metalness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Glowing Arched Art Deco Sunburst Fanlight Window (signature Poker Saint centerpiece) */}
      <group position={[0, 1.45, -5.68]}>
        <mesh>
          <circleGeometry args={[1.65, 32, 0, Math.PI]} />
          <meshBasicMaterial color="#ffefc0" transparent opacity={0.82} />
        </mesh>
        {/* Outer gold arch frame */}
        <mesh position={[0, 0, 0.02]}>
          <ringGeometry args={[1.58, 1.72, 32, 1, 0, Math.PI]} />
          <meshStandardMaterial color="#d9b25e" roughness={0.35} metalness={0.65} />
        </mesh>
        {/* Sunburst dark mullions */}
        {[-70, -45, -20, 0, 20, 45, 70].map((deg) => (
          <mesh key={deg} position={[0, 0, 0.03]} rotation={[0, 0, (deg * Math.PI) / 180]}>
            <boxGeometry args={[0.045, 1.66, 0.03]} />
            <meshStandardMaterial color="#2a0c0a" roughness={0.7} />
          </mesh>
        ))}
        {/* Horizontal sill */}
        <mesh position={[0, -0.02, 0.04]}>
          <boxGeometry args={[3.5, 0.1, 0.12]} />
          <meshStandardMaterial color="#c99f49" roughness={0.35} metalness={0.65} />
        </mesh>
      </group>

      {/* Warm Art Deco wall sconces */}
      {[-4.3, -2.65, 2.65, 4.3].map((x) => (
        <group key={x} position={[x, 1.9, -5.62]}>
          <mesh>
            <boxGeometry args={[0.16, 0.44, 0.1]} />
            <meshBasicMaterial color="#fff3c4" />
          </mesh>
          <mesh position={[0, 0.24, 0.01]}>
            <boxGeometry args={[0.24, 0.06, 0.14]} />
            <meshStandardMaterial color="#d9b25e" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.24, 0.01]}>
            <boxGeometry args={[0.24, 0.06, 0.14]} />
            <meshStandardMaterial color="#d9b25e" metalness={0.75} roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Potted Tropical Palms in rear left & right corners */}
      {[-5.3, 5.3].map((x) => (
        <PalmTree3D key={x} position={[x, -1.15, -4.7]} />
      ))}

      {/* VIP Brass Stanchions + Crimson Velvet Ropes */}
      {ropeSegments.posts.map(([x, z], idx) => (
        <group key={idx} position={[x, -1.15, z]}>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.14, 0.16, 0.06, 14]} />
            <meshStandardMaterial color="#b88c36" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.028, 0.032, 0.94, 10]} />
            <meshStandardMaterial color="#e0b960" metalness={0.85} roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.0, 0]}>
            <sphereGeometry args={[0.062, 12, 12]} />
            <meshStandardMaterial color="#f0cf7b" metalness={0.88} roughness={0.22} />
          </mesh>
        </group>
      ))}
      {ropeSegments.segs.map((geo, idx) => (
        <mesh key={idx} geometry={geo}>
          <meshStandardMaterial color="#87131e" roughness={0.78} />
        </mesh>
      ))}

      {/* 1930s Formalwear Spectators behind the ropes */}
      {spectators.map((sp, i) => (
        <SpectatorFigure3D key={i} {...sp} phaseOffset={i * 0.7} />
      ))}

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
      <mesh position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 1.3, 8]} />
        <meshStandardMaterial color="#c99f49" metalness={0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.58, 0.42, 0.14, 16]} />
        <meshStandardMaterial color="#d9b25e" metalness={0.82} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.0, 0]}>
        <cylinderGeometry args={[0.42, 0.28, 0.14, 16]} />
        <meshBasicMaterial color="#fff1c4" transparent opacity={0.92} />
      </mesh>
      <mesh position={[0, -0.1, 0]}>
        <cylinderGeometry args={[0.24, 0.12, 0.1, 14]} />
        <meshStandardMaterial color="#e8c66e" metalness={0.88} roughness={0.2} />
      </mesh>
    </group>
  );
}

function GoldDust3D() {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random spread around table & sunburst window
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
      opacity: 0.55,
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

function PalmTree3D({ position }: { position: [number, number, number] }) {
  const fronds = [0, 1, 2, 3, 4, 5, 6];
  return (
    <group position={position}>
      {/* Brass-rimmed dark planter pot */}
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.34, 0.24, 0.64, 12]} />
        <meshStandardMaterial color="#2a110d" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0.64, 0]}>
        <cylinderGeometry args={[0.37, 0.35, 0.07, 12]} />
        <meshStandardMaterial color="#c99f49" metalness={0.75} roughness={0.3} />
      </mesh>
      {/* Trunk */}
      <mesh position={[0, 1.4, 0]}>
        <cylinderGeometry args={[0.06, 0.1, 1.7, 8]} />
        <meshStandardMaterial color="#3c2618" roughness={0.9} />
      </mesh>
      {/* Stylized tropical fronds */}
      {fronds.map((i) => {
        const a = (i / fronds.length) * Math.PI * 2;
        return (
          <group key={i} position={[0, 2.25, 0]} rotation={[0, a, 0]}>
            <mesh position={[0.62, 0.18, 0]} rotation={[0, 0, -0.55]}>
              <boxGeometry args={[1.35, 0.03, 0.26]} />
              <meshStandardMaterial color="#182a13" roughness={0.85} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function SpectatorFigure3D({
  x,
  z,
  yaw,
  suit,
  gown,
  h,
  phaseOffset,
}: {
  x: number;
  z: number;
  yaw: number;
  suit: string;
  gown: boolean;
  h: number;
  phaseOffset: number;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.9 + phaseOffset) * 0.015;
  });

  return (
    <group ref={ref} position={[x, -1.15, z]} rotation={[0, yaw, 0]} scale={h}>
      {/* Legs / dress skirt */}
      <mesh geometry={gown ? SPEC_GOWN_LEG_GEO : SPEC_PANT_LEG_GEO} position={[0, 0.56, 0]} dispose={null}>
        <meshStandardMaterial color={suit} roughness={0.82} />
      </mesh>
      {/* Torso */}
      <mesh geometry={gown ? SPEC_GOWN_TORSO_GEO : SPEC_SUIT_TORSO_GEO} position={[0, 1.32, 0]} dispose={null}>
        <meshStandardMaterial color={suit} roughness={0.78} />
      </mesh>
      {/* White tuxedo shirt + bowtie for non-gown figures */}
      {!gown && (
        <>
          <mesh geometry={SPEC_SHIRT_GEO} position={[0, 1.38, 0.114]} dispose={null}>
            <meshStandardMaterial color="#f5efe2" roughness={0.5} />
          </mesh>
          <mesh geometry={SPEC_BOW_GEO} position={[0, 1.53, 0.122]} dispose={null}>
            <meshStandardMaterial color="#140c0d" roughness={0.5} />
          </mesh>
        </>
      )}
      {/* Stylized faceless 1930s head */}
      <mesh geometry={SPEC_HEAD_GEO} position={[0, 1.76, 0]} dispose={null}>
        <meshStandardMaterial color="#c99c7a" roughness={0.68} />
      </mesh>
      <mesh geometry={SPEC_HAIR_GEO} position={[0, 1.84, -0.02]} dispose={null}>
        <meshStandardMaterial color={gown ? '#d6b66f' : '#1b1412'} roughness={0.75} />
      </mesh>
    </group>
  );
}

function DramaBeams3D({ drama }: { drama: SalonDrama }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.08;
  });

  if (drama === 'none') return null;

  const isCrimson = drama === 'crimson-burst';
  const beamColor = isCrimson ? '#e62229' : '#ffe680';
  const positions = [-4.2, -2.8, -1.5, -0.4, 0.6, 1.7, 2.9, 4.2];

  return (
    <group ref={groupRef}>
      <pointLight
        position={[0, 2.6, -2.2]}
        color={isCrimson ? '#ff3b3b' : '#ffe899'}
        intensity={isCrimson ? 18 : 16}
        distance={14}
      />
      {positions.map((x, i) => (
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
