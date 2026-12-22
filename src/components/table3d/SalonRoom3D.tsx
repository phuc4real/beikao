import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SalonDrama } from '@/components/Stage';
import { getMahoganyWoodTexture } from './textures';
import { getCachedMaterial, mergeStaticParts, type MergePart } from './characterAssets';

const PILASTER_MAT = new THREE.MeshStandardMaterial({ color: '#30100c', roughness: 0.6 });
const BRASS_MAT = new THREE.MeshStandardMaterial({ color: '#d4ab55', roughness: 0.3, metalness: 0.78 });
const SCONCE_GLOW_MAT = new THREE.MeshBasicMaterial({ color: '#fff3c4' });
const ROPE_MAT = new THREE.MeshStandardMaterial({ color: '#87131e', roughness: 0.78 });
const CARPET_MAT = new THREE.MeshStandardMaterial({ color: '#4f0d14', roughness: 0.92 });
const PALM_TRUNK_MAT = new THREE.MeshStandardMaterial({ color: '#3c2618', roughness: 0.9 });
const PALM_FROND_MAT = new THREE.MeshStandardMaterial({ color: '#182a13', roughness: 0.85 });
const WINDOW_GLOW_MAT = new THREE.MeshBasicMaterial({ color: '#ffefc0', transparent: true, opacity: 0.82 });
const CHANDELIER_GLOW_MAT = new THREE.MeshBasicMaterial({ color: '#fff1c4', transparent: true, opacity: 0.92 });

interface SalonStaticGeos {
  darkWoodMerged: THREE.BufferGeometry;
  brassMerged: THREE.BufferGeometry;
  sconceGlowMerged: THREE.BufferGeometry;
  ropesMerged: THREE.BufferGeometry;
  palmTrunksMerged: THREE.BufferGeometry;
  palmFrondsMerged: THREE.BufferGeometry;
}

const ROPE_POSTS: ReadonlyArray<[number, number]> = [
  [-4.6, 1.4],
  [-4.6, -1.6],
  [-3.9, -3.5],
  [-1.7, -3.8],
  [1.7, -3.8],
  [3.9, -3.5],
  [4.6, -1.6],
  [4.6, 1.4],
];
const PILASTER_XS = [-5.2, -3.4, -1.9, 1.9, 3.4, 5.2] as const;
const SCONCE_XS = [-4.3, -2.65, 2.65, 4.3] as const;
const MULLION_DEGS = [-70, -45, -20, 0, 20, 45, 70] as const;
const PALM_XS = [-5.3, 5.3] as const;

let cachedSalonGeos: SalonStaticGeos | null = null;
function getSalonStaticGeos(): SalonStaticGeos {
  if (cachedSalonGeos) return cachedSalonGeos;

  const pilasterGeo = new THREE.BoxGeometry(0.32, 5.8, 0.16);
  const pilasterTrimGeo = new THREE.BoxGeometry(0.04, 5.5, 0.02);
  const mullionGeo = new THREE.BoxGeometry(0.045, 1.66, 0.03);
  const sillGeo = new THREE.BoxGeometry(3.5, 0.1, 0.12);
  const windowArchRingGeo = new THREE.RingGeometry(1.58, 1.72, 24, 1, 0, Math.PI);
  const carpetRingGeo = new THREE.RingGeometry(3.1, 3.22, 4);
  const sconceGlowGeo = new THREE.BoxGeometry(0.16, 0.44, 0.1);
  const sconceCapGeo = new THREE.BoxGeometry(0.24, 0.06, 0.14);
  const stBaseGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.06, 10);
  const stPostGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.94, 8);
  const stFinialGeo = new THREE.SphereGeometry(0.062, 8, 6);
  const palmPotGeo = new THREE.CylinderGeometry(0.34, 0.24, 0.64, 10);
  const palmRimGeo = new THREE.CylinderGeometry(0.37, 0.35, 0.07, 10);
  const palmTrunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 1.7, 6);
  const palmFrondGeo = new THREE.BoxGeometry(1.35, 0.03, 0.26);
  const chStemGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8);
  const chTopGeo = new THREE.CylinderGeometry(0.58, 0.42, 0.14, 14);
  const chBotGeo = new THREE.CylinderGeometry(0.24, 0.12, 0.1, 12);

  // 1. Dark mahogany architecture (pilasters + window mullions + planter pots → 1 draw call!)
  const darkWoodParts: MergePart[] = [];
  for (const x of PILASTER_XS) darkWoodParts.push({ geo: pilasterGeo, pos: [x, 1.6, -5.68] });
  for (const deg of MULLION_DEGS) {
    darkWoodParts.push({ geo: mullionGeo, pos: [0, 1.45, -5.65], rot: [0, 0, (deg * Math.PI) / 180] });
  }
  for (const x of PALM_XS) darkWoodParts.push({ geo: palmPotGeo, pos: [x, -1.15 + 0.32, -4.7] });
  const darkWoodMerged = mergeStaticParts(darkWoodParts);

  // 2. All gilded Art Deco brass trim, stanchions, chandelier & window arch (48 meshes → 1 draw call!)
  const brassParts: MergePart[] = [
    { geo: carpetRingGeo, pos: [0, -1.14, 0], rot: [-Math.PI / 2, 0, 0] },
    { geo: windowArchRingGeo, pos: [0, 1.45, -5.66] },
    { geo: sillGeo, pos: [0, 1.43, -5.64] },
    { geo: chStemGeo, pos: [0, 4.0, -0.1] },
    { geo: chTopGeo, pos: [0, 3.47, -0.1] },
    { geo: chBotGeo, pos: [0, 3.25, -0.1] },
  ];
  for (const x of PILASTER_XS) brassParts.push({ geo: pilasterTrimGeo, pos: [x, 1.6, -5.595] });
  for (const x of SCONCE_XS) {
    brassParts.push({ geo: sconceCapGeo, pos: [x, 2.14, -5.61] });
    brassParts.push({ geo: sconceCapGeo, pos: [x, 1.66, -5.61] });
  }
  for (const [x, z] of ROPE_POSTS) {
    brassParts.push({ geo: stBaseGeo, pos: [x, -1.12, z] });
    brassParts.push({ geo: stPostGeo, pos: [x, -0.65, z] });
    brassParts.push({ geo: stFinialGeo, pos: [x, -0.15, z] });
  }
  for (const x of PALM_XS) brassParts.push({ geo: palmRimGeo, pos: [x, -1.15 + 0.64, -4.7] });
  const brassMerged = mergeStaticParts(brassParts);

  // 3. Wall sconce glowing panels (4 → 1 draw call)
  const sconceGlowMerged = mergeStaticParts(SCONCE_XS.map((x) => ({ geo: sconceGlowGeo, pos: [x, 1.9, -5.62] })));

  // 4. All 7 curved velvet ropes (7 → 1 draw call)
  const ropeSegs: THREE.TubeGeometry[] = [];
  for (let i = 0; i < ROPE_POSTS.length - 1; i++) {
    const [x1, z1] = ROPE_POSTS[i]!;
    const [x2, z2] = ROPE_POSTS[i + 1]!;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x1, -0.2, z1),
      new THREE.Vector3((x1 + x2) / 2, -0.42, (z1 + z2) / 2),
      new THREE.Vector3(x2, -0.2, z2),
    ]);
    ropeSegs.push(new THREE.TubeGeometry(curve, 10, 0.032, 6, false));
  }
  const ropesMerged = mergeStaticParts(ropeSegs.map((geo) => ({ geo })));
  ropeSegs.forEach((g) => g.dispose());

  // 5. Potted tropical palm trunks & fronds (14 → 2 draw calls)
  const palmTrunksMerged = mergeStaticParts(
    PALM_XS.map((x) => ({ geo: palmTrunkGeo, pos: [x, -1.15 + 1.4, -4.7] })),
  );
  const frondParts: MergePart[] = [];
  const frondCount = 6;
  for (const px of PALM_XS) {
    for (let i = 0; i < frondCount; i++) {
      const a = (i / frondCount) * Math.PI * 2;
      const fx = px + Math.cos(a) * 0.62;
      const fz = -4.7 - Math.sin(a) * 0.62;
      frondParts.push({
        geo: palmFrondGeo,
        pos: [fx, -1.15 + 2.43, fz],
        rot: [0, a, -0.55],
      });
    }
  }
  const palmFrondsMerged = mergeStaticParts(frondParts);

  // Dispose all temporary source geometries
  [
    pilasterGeo,
    pilasterTrimGeo,
    mullionGeo,
    sillGeo,
    windowArchRingGeo,
    carpetRingGeo,
    sconceGlowGeo,
    sconceCapGeo,
    stBaseGeo,
    stPostGeo,
    stFinialGeo,
    palmPotGeo,
    palmRimGeo,
    palmTrunkGeo,
    palmFrondGeo,
    chStemGeo,
    chTopGeo,
    chBotGeo,
  ].forEach((g) => g.dispose());

  cachedSalonGeos = {
    darkWoodMerged,
    brassMerged,
    sconceGlowMerged,
    ropesMerged,
    palmTrunksMerged,
    palmFrondsMerged,
  };
  return cachedSalonGeos;
}

interface SpectatorSpec {
  x: number;
  z: number;
  yaw: number;
  suit: string;
  gown: boolean;
  hat: boolean;
  h: number;
}

// 10 lightweight 2D Art Deco VIP spectators lining the crimson velvet ropes (only 10 quads / 20 tris total!)
const SPECTATORS: readonly SpectatorSpec[] = [
  { x: -4.92, z: -0.65, yaw: 1.25, suit: '#151214', gown: false, hat: true, h: 1.02 },
  { x: -4.72, z: -2.15, yaw: 0.98, suit: '#dcd3c0', gown: false, hat: false, h: 1.04 },
  { x: -3.55, z: -4.10, yaw: 0.56, suit: '#6e141c', gown: true, hat: false, h: 0.96 },
  { x: -2.35, z: -4.34, yaw: 0.30, suit: '#191618', gown: false, hat: true, h: 1.04 },
  { x: -1.18, z: -4.46, yaw: 0.14, suit: '#dfd6c5', gown: true, hat: false, h: 0.98 },
  { x: 1.18, z: -4.46, yaw: -0.14, suit: '#161315', gown: false, hat: false, h: 1.03 },
  { x: 2.35, z: -4.34, yaw: -0.30, suit: '#75151d', gown: true, hat: false, h: 0.97 },
  { x: 3.55, z: -4.10, yaw: -0.56, suit: '#d8ceb9', gown: false, hat: true, h: 1.04 },
  { x: 4.72, z: -2.15, yaw: -0.98, suit: '#171416', gown: false, hat: false, h: 1.01 },
  { x: 4.92, z: -0.65, yaw: -1.25, suit: '#1b473a', gown: true, hat: false, h: 0.96 },
];

export function SalonRoom3D({ drama }: { drama: SalonDrama }) {
  const floorTex = useMemo(() => getMahoganyWoodTexture(8, 8), []);
  const wallTex = useMemo(() => getMahoganyWoodTexture(6, 3), []);
  const staticGeos = useMemo(() => getSalonStaticGeos(), []);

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

      {/* Merged static salon architecture (~83 props consolidated into 6 draw calls!) */}
      <mesh geometry={staticGeos.darkWoodMerged} material={PILASTER_MAT} dispose={null} />
      <mesh geometry={staticGeos.brassMerged} material={BRASS_MAT} dispose={null} />
      <mesh geometry={staticGeos.sconceGlowMerged} material={SCONCE_GLOW_MAT} dispose={null} />
      <mesh geometry={staticGeos.ropesMerged} material={ROPE_MAT} dispose={null} />
      <mesh geometry={staticGeos.palmTrunksMerged} material={PALM_TRUNK_MAT} dispose={null} />
      <mesh geometry={staticGeos.palmFrondsMerged} material={PALM_FROND_MAT} dispose={null} />

      {/* Glowing Arched Art Deco Sunburst Fanlight Glass + Chandelier Lamp */}
      <mesh position={[0, 1.45, -5.68]} material={WINDOW_GLOW_MAT}>
        <circleGeometry args={[1.65, 24, 0, Math.PI]} />
      </mesh>
      <mesh position={[0, 3.35, -0.1]} material={CHANDELIER_GLOW_MAT}>
        <cylinderGeometry args={[0.42, 0.28, 0.14, 14]} />
      </mesh>

      {/* 10 lightweight 2D Art Deco VIP Spectators behind the velvet ropes */}
      <SpectatorCutouts2D />

      {/* Warm floating gold dust motes in the sunburst light shafts */}
      <GoldDust3D />

      {/* Theatrical Full-Room 3D Drama VFX (Gold Beams / Crimson Speed-Lines) */}
      <DramaBeams3D drama={drama} />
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

const SPEC_CUTOUT_GEO = new THREE.PlaneGeometry(0.92, 1.92);
const specCutoutTexCache = new Map<string, THREE.CanvasTexture | null>();

function getSpectatorCutoutTexture(sp: SpectatorSpec): THREE.CanvasTexture | null {
  const key = `${sp.suit}-${sp.gown ? 'g' : 'm'}-${sp.hat ? 'h' : 'n'}`;
  if (specCutoutTexCache.has(key)) return specCutoutTexCache.get(key)!;
  if (typeof document === 'undefined') {
    specCutoutTexCache.set(key, null);
    return null;
  }

  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) {
    specCutoutTexCache.set(key, null);
    return null;
  }

  ctx.clearRect(0, 0, W, H);
  const cx = W / 2;

  // Warm Art Deco golden rim shadow outline behind the 2D silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(248, 214, 130, 0.45)';
  ctx.shadowBlur = 10;

  if (sp.gown) {
    // 1930s Shanghai socialite evening gown silhouette
    ctx.fillStyle = sp.suit;
    ctx.beginPath();
    ctx.moveTo(cx - 34, 152);
    ctx.quadraticCurveTo(cx - 46, 210, cx - 28, 245); // waist
    ctx.quadraticCurveTo(cx - 48, 340, cx - 64, 502); // sweeping gown skirt
    ctx.lineTo(cx + 64, 502);
    ctx.quadraticCurveTo(cx + 48, 340, cx + 28, 245);
    ctx.quadraticCurveTo(cx + 46, 210, cx + 34, 152);
    ctx.closePath();
    ctx.fill();

    // Soft silk drape shadow & highlight
    const gShade = ctx.createLinearGradient(cx - 50, 150, cx + 55, 500);
    gShade.addColorStop(0, 'rgba(255, 232, 184, 0.22)');
    gShade.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
    gShade.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
    ctx.fillStyle = gShade;
    ctx.fill();

    // Graceful slender arms
    ctx.strokeStyle = '#d4a684';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 34, 162);
    ctx.quadraticCurveTo(cx - 52, 224, cx - 36, 272);
    ctx.moveTo(cx + 34, 162);
    ctx.quadraticCurveTo(cx + 58, 214, cx + 44, 246);
    ctx.stroke();

    // Art Deco gold waist sash
    ctx.fillStyle = '#e4be66';
    ctx.fillRect(cx - 29, 238, 58, 10);

    // Neck & oval face
    ctx.fillStyle = '#d8aa88';
    ctx.fillRect(cx - 10, 118, 20, 38);
    ctx.beginPath();
    ctx.ellipse(cx, 96, 25, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1930s wavy bob hair
    ctx.fillStyle = '#1b1210';
    ctx.beginPath();
    ctx.ellipse(cx, 88, 33, 35, 0, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(cx + 36, 122, cx + 22, 130);
    ctx.quadraticCurveTo(cx, 118, cx - 22, 130);
    ctx.quadraticCurveTo(cx - 36, 122, cx - 32, 96);
    ctx.fill();

    // Pearl necklace & earring glints
    ctx.fillStyle = '#faf2df';
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * 7, 152 + Math.abs(i) * 1.4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx - 24, 110, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 24, 110, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle Art Deco gold champagne flute in raised hand
    ctx.strokeStyle = '#f2d07a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + 48, 246);
    ctx.lineTo(cx + 50, 224);
    ctx.moveTo(cx + 42, 246);
    ctx.lineTo(cx + 56, 246);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 234, 168, 0.72)';
    ctx.beginPath();
    ctx.moveTo(cx + 42, 204);
    ctx.lineTo(cx + 58, 204);
    ctx.lineTo(cx + 50, 226);
    ctx.closePath();
    ctx.fill();
  } else {
    // 1930s Shanghai gentleman tuxedo silhouette
    ctx.fillStyle = sp.suit;
    // Trousers
    ctx.beginPath();
    ctx.moveTo(cx - 36, 272);
    ctx.lineTo(cx - 42, 502);
    ctx.lineTo(cx - 8, 502);
    ctx.lineTo(cx, 336);
    ctx.lineTo(cx + 8, 502);
    ctx.lineTo(cx + 42, 502);
    ctx.lineTo(cx + 36, 272);
    ctx.closePath();
    ctx.fill();

    // Tailored broad-shoulder jacket
    ctx.beginPath();
    ctx.moveTo(cx - 56, 156);
    ctx.quadraticCurveTo(cx - 64, 212, cx - 52, 290);
    ctx.lineTo(cx + 52, 290);
    ctx.quadraticCurveTo(cx + 64, 212, cx + 56, 156);
    ctx.quadraticCurveTo(cx, 138, cx - 56, 156);
    ctx.closePath();
    ctx.fill();

    // Subtle fabric shading
    const sShade = ctx.createLinearGradient(cx - 60, 145, cx + 60, 480);
    sShade.addColorStop(0, 'rgba(255, 234, 190, 0.16)');
    sShade.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    sShade.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
    ctx.fillStyle = sShade;
    ctx.fill();

    // Crisp white dress shirt V + black bow tie + pocket square
    ctx.fillStyle = '#f4eee0';
    ctx.beginPath();
    ctx.moveTo(cx - 22, 148);
    ctx.lineTo(cx + 22, 148);
    ctx.lineTo(cx, 232);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#140c0d';
    ctx.beginPath();
    ctx.moveTo(cx, 160);
    ctx.lineTo(cx - 16, 152);
    ctx.lineTo(cx - 16, 168);
    ctx.closePath();
    ctx.moveTo(cx, 160);
    ctx.lineTo(cx + 16, 152);
    ctx.lineTo(cx + 16, 168);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f4eee0';
    ctx.fillRect(cx + 20, 186, 14, 5);

    // Neck & head
    ctx.fillStyle = '#cfa07d';
    ctx.fillRect(cx - 12, 118, 24, 34);
    ctx.beginPath();
    ctx.ellipse(cx, 94, 26, 33, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair or 1930s Fedora with gold ribbon
    ctx.fillStyle = '#181210';
    ctx.beginPath();
    ctx.ellipse(cx, 78, 27, 22, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    if (sp.hat) {
      ctx.fillStyle = '#1c181a';
      // Crown
      ctx.beginPath();
      ctx.moveTo(cx - 28, 72);
      ctx.quadraticCurveTo(cx - 24, 34, cx, 38);
      ctx.quadraticCurveTo(cx + 24, 34, cx + 28, 72);
      ctx.closePath();
      ctx.fill();
      // Gold hatband
      ctx.fillStyle = '#e5be64';
      ctx.fillRect(cx - 28, 63, 56, 8);
      // Curved snap-brim
      ctx.fillStyle = '#1c181a';
      ctx.beginPath();
      ctx.ellipse(cx, 73, 52, 9, -0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  specCutoutTexCache.set(key, tex);
  return tex;
}

/**
 * 4 crisp 2D Art Deco illustrated spectator cutouts behind the velvet ropes
 * (only 4 draw calls / 8 triangles total, animated by 1 shared useFrame).
 */
function SpectatorCutouts2D() {
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < SPECTATORS.length; i++) {
      const m = meshRefs.current[i];
      if (!m) continue;
      const phase = i * 1.4;
      m.rotation.z = Math.sin(t * 0.85 + phase) * 0.015;
      m.position.y = -1.15 + 0.96 * SPECTATORS[i]!.h + Math.sin(t * 1.3 + phase) * 0.008;
    }
  });

  return (
    <group>
      {SPECTATORS.map((sp, i) => {
        const mat = getCachedMaterial(`spec-2d-${sp.suit}-${sp.gown ? 'g' : 'm'}-${sp.hat ? 'h' : 'n'}`, () => {
          const tex = getSpectatorCutoutTexture(sp);
          return new THREE.MeshStandardMaterial({
            map: tex ?? undefined,
            transparent: true,
            alphaTest: 0.25,
            roughness: 0.72,
            metalness: 0.06,
            emissive: '#382012',
            emissiveIntensity: 0.14,
            side: THREE.DoubleSide,
          });
        });
        return (
          <mesh
            key={i}
            ref={(el) => {
              meshRefs.current[i] = el;
            }}
            geometry={SPEC_CUTOUT_GEO}
            material={mat}
            position={[sp.x, -1.15 + 0.96 * sp.h, sp.z]}
            rotation={[0, sp.yaw * 0.65, 0]}
            scale={sp.h}
            dispose={null}
          />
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
