import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type CharacterPersona = 'cao_tien' | 'hua_van_cuong' | 'phung_trinh_trinh' | 'dinh_luc';

const PERSONA_ORDER: readonly CharacterPersona[] = [
  'cao_tien',
  'hua_van_cuong',
  'phung_trinh_trinh',
  'dinh_luc',
];

const NAMED_PERSONAS: Record<string, CharacterPersona> = {
  'cao tiến': 'cao_tien',
  'hứa văn cường': 'hua_van_cuong',
  'phùng trình trình': 'phung_trinh_trinh',
  'đinh lực': 'dinh_luc',
};

/**
 * Resolve a player's character archetype so it always matches their 2D
 * 1930s Shanghai oil-painting portrait in Avatar.tsx.
 */
export function resolveCharacterPersona(name: string, seatIndex: number): CharacterPersona {
  const key = name.trim().toLowerCase();
  const named = NAMED_PERSONAS[key];
  if (named) return named;
  if (!key) return PERSONA_ORDER[Math.abs(seatIndex) % PERSONA_ORDER.length]!;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return PERSONA_ORDER[(hash >>> 0) % PERSONA_ORDER.length]!;
}

export function isNamedSignaturePersona(name: string): boolean {
  return name.trim().toLowerCase() in NAMED_PERSONAS;
}

export interface CharacterPalette {
  suit: string;
  lapel: string;
  vest: string;
  tie: string;
  scarf: string;
  skin: string;
  hair: string;
  lip: string;
  hat: string;
  hatBand: string;
  accent: string;
  isQipao: boolean;
  hasPinstripe: boolean;
}

const QIPAO_VARIANTS = ['#7d121d', '#154738', '#203159', '#561b47'] as const;
const TUX_VARIANTS = ['#16161a', '#1b2434', '#2b191d', '#23201c'] as const;
const BOSS_VARIANTS = ['#202127', '#292220', '#1c242d', '#2b2025'] as const;
const BOSS_TIES = ['#7d1620', '#8f2419', '#1e4a38', '#54224f'] as const;

export function getCharacterPalette(
  persona: CharacterPersona,
  name: string,
  seatIndex: number,
): CharacterPalette {
  const signature = isNamedSignaturePersona(name);
  const v = Math.abs(seatIndex);

  if (persona === 'phung_trinh_trinh') {
    const dress = signature ? '#80131e' : QIPAO_VARIANTS[v % QIPAO_VARIANTS.length]!;
    return {
      suit: dress,
      lapel: '#d9b157',
      vest: dress,
      tie: '#d9b157',
      scarf: '#f2e8d4',
      skin: '#e8bf9c',
      hair: '#171110',
      lip: '#a82834',
      hat: '#1e191b',
      hatBand: '#d9b157',
      accent: '#e5c16c',
      isQipao: true,
      hasPinstripe: false,
    };
  }

  if (persona === 'dinh_luc') {
    const suit = signature ? '#222228' : BOSS_VARIANTS[v % BOSS_VARIANTS.length]!;
    const tie = signature ? '#7d1520' : BOSS_TIES[v % BOSS_TIES.length]!;
    return {
      suit,
      lapel: suit,
      vest: '#18181d',
      tie,
      scarf: '#f2e9d6',
      skin: '#d9a984',
      hair: '#1a1513',
      lip: '#9f6c58',
      hat: '#201c1d',
      hatBand: '#110d0e',
      accent: '#d9b157',
      isQipao: false,
      hasPinstripe: true,
    };
  }

  if (persona === 'hua_van_cuong') {
    const suit = signature ? '#17171b' : TUX_VARIANTS[v % TUX_VARIANTS.length]!;
    return {
      suit,
      lapel: '#0e0e11',
      vest: '#121216',
      tie: '#100e10',
      scarf: '#f1e7d2',
      skin: '#e2b591',
      hair: '#16110f',
      lip: '#a5705c',
      hat: '#1c1819',
      hatBand: '#d9b157',
      accent: '#e3bf6b',
      isQipao: false,
      hasPinstripe: false,
    };
  }

  // cao_tien
  const suit = signature ? '#141519' : TUX_VARIANTS[(v + 1) % TUX_VARIANTS.length]!;
  return {
    suit,
    lapel: '#0b0b0e',
    vest: '#111216',
    tie: '#0f0d10',
    scarf: '#f5efe2',
    skin: '#deb08b',
    hair: '#120e0d',
    lip: '#9e6b58',
    hat: '#1a1719',
    hatBand: '#d9b157',
    accent: '#ecc975',
    isQipao: false,
    hasPinstripe: false,
  };
}

// ── Shared 3D Art Deco Salon Armchair Geometries (3 draw calls/seat) ─────────

export interface MergePart {
  geo: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
}

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3(1, 1, 1);

export function mergeStaticParts(parts: MergePart[]): THREE.BufferGeometry {
  const normalized: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    if (part.pos || part.rot || part.scale !== undefined) {
      const p = part.pos ?? [0, 0, 0];
      const r = part.rot ?? [0, 0, 0];
      const s = part.scale;
      _pos.set(p[0], p[1], p[2]);
      _euler.set(r[0], r[1], r[2], 'XYZ');
      _quat.setFromEuler(_euler);
      if (typeof s === 'number') _scl.set(s, s, s);
      else if (s) _scl.set(s[0], s[1], s[2]);
      else _scl.set(1, 1, 1);
      _mat.compose(_pos, _quat, _scl);
      g.applyMatrix4(_mat);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr);
    }
    normalized.push(g);
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged;
}

const mergeParts = mergeStaticParts;

function createTaperedTube(
  points: THREE.Vector3[],
  tubularSegs: number,
  radialSegs: number,
  radiusFn: (t: number) => number,
  aspectRatio = 1,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    const N = frames.normals[i]!;
    const B = frames.binormals[i]!;
    const r = Math.max(0.0005, radiusFn(t));
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      v.copy(pt).addScaledVector(N, Math.cos(theta) * r).addScaledVector(B, Math.sin(theta) * r * aspectRatio);
      positions.push(v.x, v.y, v.z);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface SalonChairGeometries {
  chairWoodMerged: THREE.BufferGeometry;
  chairCushion: THREE.BufferGeometry;
  chairGoldMerged: THREE.BufferGeometry;
}

let cachedChairGeos: SalonChairGeometries | null = null;

/**
 * Ornate 1930s Art Deco arched mahogany & tufted velvet salon armchair
 * (created once, shared across all seats — only 3 draw calls).
 */
export function getSalonChairGeometries(): SalonChairGeometries {
  if (cachedChairGeos) return cachedChairGeos;

  const outer = new THREE.Shape();
  outer.moveTo(-0.34, -0.92);
  outer.lineTo(-0.36, 0.14);
  outer.quadraticCurveTo(-0.36, 0.42, 0, 0.48);
  outer.quadraticCurveTo(0.36, 0.42, 0.36, 0.14);
  outer.lineTo(0.34, -0.92);
  outer.closePath();

  const frame = new THREE.ExtrudeGeometry(outer, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
    curveSegments: 8,
  });
  frame.translate(0, 0, -0.028);

  const inner = new THREE.Shape();
  inner.moveTo(-0.285, -0.52);
  inner.lineTo(-0.30, 0.13);
  inner.quadraticCurveTo(-0.295, 0.36, 0, 0.41);
  inner.quadraticCurveTo(0.295, 0.36, 0.30, 0.13);
  inner.lineTo(0.285, -0.52);
  inner.closePath();

  const chairCushion = new THREE.ExtrudeGeometry(inner, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 8,
  });
  chairCushion.translate(0, 0, -0.006);

  const buildArm = (side: -1 | 1) =>
    createTaperedTube(
      [
        new THREE.Vector3(side * 0.33, -0.04, -0.24),
        new THREE.Vector3(side * 0.36, -0.06, -0.10),
        new THREE.Vector3(side * 0.35, -0.07, 0.06),
        new THREE.Vector3(side * 0.33, -0.18, 0.11),
      ],
      8,
      7,
      (t) => 0.028 + 0.008 * Math.sin(t * Math.PI),
      0.72,
    );

  const armLeft = buildArm(-1);
  const armRight = buildArm(1);
  const chairWoodMerged = mergeParts([
    { geo: frame },
    { geo: armLeft, pos: [0, 0, 0.24] },
    { geo: armRight, pos: [0, 0, 0.24] },
  ]);
  frame.dispose();
  armLeft.dispose();
  armRight.dispose();

  const crestShape = new THREE.Shape();
  crestShape.absarc(0, 0, 0.072, 0, Math.PI, false);
  crestShape.lineTo(-0.072, 0);
  const chairCrest = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 8,
  });

  const chairBrassTrim = createTaperedTube(
    [
      new THREE.Vector3(-0.355, 0.14, 0.02),
      new THREE.Vector3(-0.26, 0.36, 0.02),
      new THREE.Vector3(0, 0.48, 0.02),
      new THREE.Vector3(0.26, 0.36, 0.02),
      new THREE.Vector3(0.355, 0.14, 0.02),
    ],
    14,
    6,
    () => 0.011,
    1,
  );

  const chairGoldMerged = mergeParts([
    { geo: chairBrassTrim },
    { geo: chairCrest, pos: [0, 0.43, 0.015] },
  ]);
  chairCrest.dispose();
  chairBrassTrim.dispose();

  cachedChairGeos = { chairWoodMerged, chairCushion, chairGoldMerged };
  return cachedChairGeos;
}

// ── Cached Velvet Texture & Shared Material Registry ──────────────────────────

let velvetTex: THREE.CanvasTexture | null | undefined;
export function getChairVelvetTexture(): THREE.CanvasTexture | null {
  if (velvetTex !== undefined) return velvetTex;
  if (typeof document === 'undefined') {
    velvetTex = null;
    return null;
  }
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) {
    velvetTex = null;
    return null;
  }
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#4a1119');
  grad.addColorStop(0.16, '#691924');
  grad.addColorStop(0.33, '#440e16');
  grad.addColorStop(0.5, '#6d1b26');
  grad.addColorStop(0.67, '#440e16');
  grad.addColorStop(0.84, '#691924');
  grad.addColorStop(1, '#4a1119');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  velvetTex = tex;
  return tex;
}

const matCache = new Map<string, THREE.Material>();

export function getCachedMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = matCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  matCache.set(key, created);
  return created;
}
