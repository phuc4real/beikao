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
 * Resolve a player's 3D character archetype so it always matches their 2D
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

// ── Geometry Merging & Sculpting Helpers ──────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function gauss(d: number, sigma: number): number {
  const k = d / sigma;
  return Math.exp(-k * k);
}

interface MergePart {
  geo: THREE.BufferGeometry;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: number | [number, number, number];
}

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();

/**
 * Bake local transforms and merge static sub-meshes sharing a material into a
 * single GPU draw call, normalizing attributes so mergeGeometries never fails.
 */
function mergeParts(parts: MergePart[], keepUv = false): THREE.BufferGeometry {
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

    // Strip any extra attributes (tangent, color, etc.) for uniform merging
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && !(keepUv && attr === 'uv')) {
        g.deleteAttribute(attr);
      }
    }
    if (keepUv && !g.attributes.uv) {
      const count = g.attributes.position!.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }

    normalized.push(g);
  }

  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged;
}

/**
 * Sweep an elliptical cross-section with a custom radius profile along a 3D curve.
 */
export function createTaperedTubeGeometry(
  points: THREE.Vector3[],
  tubularSegs: number,
  radialSegs: number,
  radiusFn: (t: number) => number,
  aspectRatio = 1,
  capEnds = true,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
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
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const c = Math.cos(theta) * r;
      const s = Math.sin(theta) * r * aspectRatio;
      v.copy(pt).addScaledVector(N, c).addScaledVector(B, s);
      positions.push(v.x, v.y, v.z);
      uvs.push(u, t);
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

  if (capEnds) {
    curve.getPointAt(0, pt);
    const startCenter = positions.length / 3;
    positions.push(pt.x, pt.y, pt.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(startCenter, j + 1, j);
    }
    curve.getPointAt(1, pt);
    const endCenter = positions.length / 3;
    const base = tubularSegs * stride;
    positions.push(pt.x, pt.y, pt.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(endCenter, base + j, base + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted anatomical head mesh (tuned 20×16 segments for smooth laptop-friendly rendering).
 */
function createSculptedHeadGeometry(feminine: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 16);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const rx = feminine ? 0.136 : 0.148;
  const ry = feminine ? 0.176 : 0.188;
  const rz = feminine ? 0.154 : 0.166;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const ax = Math.abs(nx);

    let sx = 1;
    let sy = 1;
    let dz = 0;

    if (ny < 0.08) {
      const t = clamp((0.08 - ny) / 1.08, 0, 1);
      if (feminine) {
        sx -= 0.37 * Math.pow(t, 1.48);
        dz += 0.045 * gauss(ny + 0.78, 0.24) * Math.max(0, nz);
      } else {
        sx -= 0.29 * Math.pow(t, 1.72);
        sx += 0.055 * gauss(ny + 0.38, 0.21) * Math.max(0, ax - 0.35);
        dz += 0.068 * gauss(ny + 0.80, 0.23) * Math.max(0, nz);
      }
      if (nz < 0) dz += 0.08 * t * Math.abs(nz);
    }

    if (ny > 0.05 && ny < 0.55 && nz > 0.05 && ax > 0.55) {
      sx -= 0.048 * gauss(ny - 0.28, 0.22) * clamp((ax - 0.55) / 0.45, 0, 1);
    }

    if (ny > 0.05 && nz < -0.1) {
      dz -= 0.065 * gauss(ny - 0.32, 0.35) * Math.abs(nz);
    }

    if (nz > 0.22) {
      const cheek = gauss(ny + 0.06, 0.18) * gauss(ax - 0.56, 0.24) * clamp((nz - 0.22) / 0.78, 0, 1);
      sx += (feminine ? 0.055 : 0.042) * cheek;
      dz += (feminine ? 0.038 : 0.030) * cheek;
    }

    if (nz > 0.52) {
      const front = clamp((nz - 0.52) / 0.48, 0, 1);
      const brow = gauss(ny - 0.23, 0.11) * gauss(ax, 0.58) * front;
      dz += (feminine ? 0.022 : 0.048) * brow;
      const socket = gauss(ny - 0.06, 0.11) * gauss(ax - 0.34, 0.16) * front;
      dz -= 0.062 * socket;
    }

    if (ny > 0.72) {
      sy += 0.025 * clamp((ny - 0.72) / 0.28, 0, 1);
    }

    pos.setXYZ(i, nx * sx * rx, ny * sy * ry, (nz + dz) * rz);
  }

  geo.computeVertexNormals();
  return geo;
}

function createNoseGeometry(feminine: boolean): THREE.BufferGeometry {
  const s = feminine ? 0.86 : 1.0;
  return createTaperedTubeGeometry(
    [
      new THREE.Vector3(0, 0.034 * s, 0.0),
      new THREE.Vector3(0, 0.008 * s, 0.017 * s),
      new THREE.Vector3(0, -0.018 * s, 0.024 * s),
      new THREE.Vector3(0, -0.026 * s, 0.010 * s),
    ],
    6,
    6,
    (t) => {
      if (t < 0.25) return (0.010 + t * 0.012) * s;
      if (t < 0.78) return (0.013 + (t - 0.25) * 0.013) * s;
      return Math.max(0.006, 0.020 - (t - 0.78) * 0.045) * s;
    },
    0.88,
    true,
  );
}

/**
 * Lofted anatomical upper torso (tuned 20×12 segments).
 */
function createTorsoGeometry(feminine: boolean): THREE.BufferGeometry {
  const radialSegs = 20;
  const heightSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const slices: Array<[number, number, number, number, number, number]> = feminine
    ? [
        [0.0, -0.16, 0.198, 0.132, 0.136, 0.92],
        [0.16, -0.06, 0.168, 0.118, 0.118, 0.94],
        [0.32, 0.03, 0.162, 0.120, 0.114, 0.95],
        [0.54, 0.16, 0.190, 0.154, 0.122, 0.93],
        [0.74, 0.29, 0.205, 0.128, 0.118, 0.88],
        [0.88, 0.37, 0.172, 0.104, 0.102, 0.90],
        [1.0, 0.43, 0.076, 0.074, 0.074, 0.98],
      ]
    : [
        [0.0, -0.16, 0.228, 0.148, 0.138, 0.88],
        [0.24, -0.01, 0.236, 0.158, 0.142, 0.86],
        [0.56, 0.18, 0.266, 0.172, 0.150, 0.82],
        [0.78, 0.31, 0.284, 0.160, 0.146, 0.78],
        [0.90, 0.38, 0.236, 0.130, 0.124, 0.84],
        [1.0, 0.44, 0.104, 0.094, 0.094, 0.96],
      ];

  const sampleSlice = (t: number) => {
    for (let i = 0; i < slices.length - 1; i++) {
      const a = slices[i]!;
      const b = slices[i + 1]!;
      if (t <= b[0] || i === slices.length - 2) {
        const span = Math.max(1e-5, b[0] - a[0]);
        const u = clamp((t - a[0]) / span, 0, 1);
        const s = u * u * (3 - 2 * u);
        return {
          y: THREE.MathUtils.lerp(a[1], b[1], s),
          rx: THREE.MathUtils.lerp(a[2], b[2], s),
          rzF: THREE.MathUtils.lerp(a[3], b[3], s),
          rzB: THREE.MathUtils.lerp(a[4], b[4], s),
          sq: THREE.MathUtils.lerp(a[5], b[5], s),
        };
      }
    }
    const last = slices[slices.length - 1]!;
    return { y: last[1], rx: last[2], rzF: last[3], rzB: last[4], sq: last[5] };
  };

  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const { y, rx, rzF, rzB, sq } = sampleSlice(t);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const sc = Math.sign(cos) * Math.pow(Math.abs(cos), sq);
      const ss = Math.sign(sin) * Math.pow(Math.abs(sin), sq);

      const x = sc * rx;
      let z = ss * (ss >= 0 ? rzF : rzB);

      if (ss > 0.15) {
        if (feminine) {
          const bustH = gauss(t - 0.54, 0.14);
          const twin = 0.65 + 0.35 * gauss(Math.abs(cos) - 0.42, 0.28);
          z += 0.018 * bustH * twin * ss;
        } else {
          const pecH = gauss(t - 0.64, 0.16);
          z += 0.012 * pecH * ss;
        }
      }

      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const topSlice = sampleSlice(1);
  const topCenter = positions.length / 3;
  positions.push(0, topSlice.y, 0);
  uvs.push(0.5, 1);
  const topBase = heightSegs * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(topCenter, topBase + j + 1, topBase + j);
  }

  const botSlice = sampleSlice(0);
  const botCenter = positions.length / 3;
  positions.push(0, botSlice.y, 0);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(botCenter, j, j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createLapelGeometry(side: -1 | 1, peaked: boolean): THREE.BufferGeometry {
  const s = side;
  const shape = new THREE.Shape();
  if (peaked) {
    shape.moveTo(0, -0.22);
    shape.lineTo(s * 0.025, 0.14);
    shape.lineTo(s * 0.072, 0.11);
    shape.lineTo(s * 0.054, 0.065);
    shape.lineTo(s * 0.108, 0.078);
    shape.lineTo(s * 0.082, -0.08);
    shape.lineTo(s * 0.028, -0.22);
  } else {
    shape.moveTo(0, -0.22);
    shape.lineTo(s * 0.024, 0.145);
    shape.quadraticCurveTo(s * 0.095, 0.08, s * 0.082, -0.05);
    shape.quadraticCurveTo(s * 0.062, -0.15, s * 0.022, -0.22);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 6,
  });

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 1.45 - Math.max(0, y - 0.02) * 0.16);
  }
  geo.computeVertexNormals();
  return geo;
}

function createShirtPlastronGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.088, 0.18);
  shape.lineTo(0.088, 0.18);
  shape.lineTo(0.048, -0.19);
  shape.lineTo(-0.048, -0.19);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 1.3 - Math.max(0, y - 0.04) * 0.14);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBowTieWingGeometry(side: -1 | 1): THREE.BufferGeometry {
  const s = side;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.011);
  shape.quadraticCurveTo(s * 0.036, -0.022, s * 0.062, -0.028);
  shape.quadraticCurveTo(s * 0.070, 0, s * 0.062, 0.028);
  shape.quadraticCurveTo(s * 0.036, 0.022, 0, 0.011);
  shape.closePath();

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 5,
  });
}

function createNecktieBladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.012, 0.01);
  shape.lineTo(0.012, 0.01);
  shape.lineTo(0.026, -0.195);
  shape.lineTo(0, -0.235);
  shape.lineTo(-0.026, -0.195);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
  });
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bulge = Math.sin(clamp((-y) / 0.24, 0, 1) * Math.PI) * 0.018;
    pos.setZ(i, z + bulge);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 1930s Noir Fedora (tuned 24×3 brim & 20×6 teardrop crown).
 */
function createFedoraGeometries(): {
  feltMerged: THREE.BufferGeometry;
  band: THREE.BufferGeometry;
} {
  const radSegs = 24;
  const ringSegs = 3;
  const innerR = 0.146;
  const outerR = 0.258;
  const brimPos: number[] = [];
  const brimIdx: number[] = [];

  const brimHeight = (rNorm: number, theta: number): number => {
    const zCos = Math.cos(theta);
    const xSin = Math.sin(theta);
    const frontDrop = -0.036 * Math.max(0, zCos) * rNorm * rNorm;
    const backLift = 0.032 * Math.max(0, -zCos) * rNorm * rNorm;
    const sideArch = 0.012 * (xSin * xSin) * rNorm;
    return frontDrop + backLift + sideArch;
  };

  const vertsPerLayer = (ringSegs + 1) * (radSegs + 1);
  for (let layer = 0; layer < 2; layer++) {
    const yOff = layer === 0 ? 0.006 : -0.006;
    for (let r = 0; r <= ringSegs; r++) {
      const rNorm = r / ringSegs;
      const rad = THREE.MathUtils.lerp(innerR, outerR, rNorm);
      for (let j = 0; j <= radSegs; j++) {
        const theta = (j / radSegs) * Math.PI * 2;
        const x = Math.sin(theta) * rad * 0.94;
        const z = Math.cos(theta) * rad * 1.04;
        const y = brimHeight(rNorm, theta) + yOff * (1 - 0.35 * rNorm);
        brimPos.push(x, y, z);
      }
    }
  }

  const stride = radSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let j = 0; j < radSegs; j++) {
      const a = r * stride + j;
      const b = (r + 1) * stride + j;
      const c = (r + 1) * stride + (j + 1);
      const d = r * stride + (j + 1);
      brimIdx.push(a, d, b, b, d, c);
      const a2 = vertsPerLayer + a;
      const b2 = vertsPerLayer + b;
      const c2 = vertsPerLayer + c;
      const d2 = vertsPerLayer + d;
      brimIdx.push(a2, b2, d2, b2, c2, d2);
    }
  }
  const outerBase = ringSegs * stride;
  for (let j = 0; j < radSegs; j++) {
    const t0 = outerBase + j;
    const t1 = outerBase + j + 1;
    const b0 = vertsPerLayer + outerBase + j;
    const b1 = vertsPerLayer + outerBase + j + 1;
    brimIdx.push(t0, b0, t1, t1, b0, b1);
  }

  const brim = new THREE.BufferGeometry();
  brim.setAttribute('position', new THREE.Float32BufferAttribute(brimPos, 3));
  brim.setIndex(brimIdx);
  brim.computeVertexNormals();

  const crown = new THREE.CylinderGeometry(0.132, 0.152, 0.145, 20, 6, false);
  crown.translate(0, 0.072, 0);
  const cPos = crown.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    let x = cPos.getX(i);
    let y = cPos.getY(i);
    let z = cPos.getZ(i);
    x *= 0.94;
    z *= 1.05;
    const hNorm = clamp(y / 0.145, 0, 1);
    if (hNorm > 0.72) {
      const centerLine = gauss(x, 0.048);
      y -= 0.026 * centerLine * clamp((hNorm - 0.72) / 0.28, 0, 1);
    }
    if (z > 0.02 && hNorm > 0.32 && hNorm < 0.96) {
      const pinch = gauss(z - 0.09, 0.055) * gauss(Math.abs(x) - 0.085, 0.045) * gauss(hNorm - 0.68, 0.24);
      x *= 1 - 0.24 * pinch;
    }
    y -= z * 0.08 * hNorm;
    cPos.setXYZ(i, x, y, z);
  }
  crown.computeVertexNormals();

  const feltMerged = mergeParts([{ geo: brim }, { geo: crown }]);
  brim.dispose();
  crown.dispose();

  const band = new THREE.CylinderGeometry(0.151, 0.155, 0.032, 20, 1, true);
  band.translate(0, 0.018, 0);
  band.scale(0.945, 1, 1.055);

  return { feltMerged, band };
}

function createHairCapGeometry(feminine: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const rx = feminine ? 0.144 : 0.155;
  const ry = feminine ? 0.184 : 0.194;
  const rz = feminine ? 0.164 : 0.174;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    let sx = 1.015;
    let sy = 1.03;
    let sz = 1.02;
    let dy = 0;

    if (nz > -0.05) {
      const frontWeight = clamp((nz + 0.05) / 1.05, 0, 1);
      const rimWeight = clamp((0.68 - ny) / 0.88, 0, 1);
      const partDip = feminine ? 0.04 * gauss(nx + 0.25, 0.35) : 0.03 * gauss(nx - 0.22, 0.35);
      dy += (0.52 - partDip) * frontWeight * rimWeight;
      sz -= 0.03 * frontWeight * rimWeight;
    }

    if (nz < -0.1) {
      const backWeight = clamp((-nz - 0.1) / 0.9, 0, 1);
      const lowWeight = clamp((0.35 - ny) / 0.65, 0, 1);
      dy -= (feminine ? 0.30 : 0.22) * backWeight * lowWeight;
      sz += 0.055 * backWeight;
    }

    if (feminine && Math.abs(nx) > 0.55 && ny < 0.42) {
      sx += 0.085 * gauss(ny - 0.08, 0.32);
    } else if (!feminine && ny > 0.42 && nz > 0.0) {
      sy += 0.075 * gauss(nx + 0.14, 0.58) * clamp(nz, 0, 1);
    }

    pos.setXYZ(i, nx * sx * rx, (ny * sy + dy) * ry, nz * sz * rz);
  }

  geo.computeVertexNormals();
  return geo;
}

function createSalonChairGeometries(): {
  woodMerged: THREE.BufferGeometry;
  cushion: THREE.BufferGeometry;
  goldMerged: THREE.BufferGeometry;
} {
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

  const cushion = new THREE.ExtrudeGeometry(inner, {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 8,
  });
  cushion.translate(0, 0, -0.006);

  const buildArm = (side: -1 | 1) =>
    createTaperedTubeGeometry(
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
      true,
    );

  const armLeft = buildArm(-1);
  const armRight = buildArm(1);
  const woodMerged = mergeParts([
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

  const chairBrassTrim = createTaperedTubeGeometry(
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
    true,
  );

  const goldMerged = mergeParts([
    { geo: chairBrassTrim },
    { geo: chairCrest, pos: [0, 0.43, 0.015] },
  ]);
  chairCrest.dispose();
  chairBrassTrim.dispose();

  return { woodMerged, cushion, goldMerged };
}

// ── Procedural CanvasTextures (lazy-cached, zero network cost) ────────────────

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function finalizeTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const suitTexCache = new Map<string, THREE.CanvasTexture | null>();

export function getFabricTexture(
  baseColor: string,
  style: 'tux' | 'pinstripe' | 'qipao',
): THREE.CanvasTexture | null {
  const key = `${style}-${baseColor}`;
  if (suitTexCache.has(key)) return suitTexCache.get(key)!;

  const res = makeCanvas(256, 256);
  if (!res) {
    suitTexCache.set(key, null);
    return null;
  }
  const [c, ctx] = res;
  const S = 256;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, S, S);

  if (style === 'tux') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.lineWidth = 1;
    for (let i = -S; i < S * 2; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    for (let i = 0; i < S; i += 8) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(S, i);
      ctx.stroke();
    }
    const tex = finalizeTex(c, 3, 2);
    suitTexCache.set(key, tex);
    return tex;
  }

  if (style === 'pinstripe') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
    ctx.lineWidth = 1;
    for (let y = 0; y < S; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    for (let x = 8; x < S; x += 16) {
      ctx.fillStyle = 'rgba(232, 224, 206, 0.26)';
      ctx.fillRect(x, 0, 1.5, S);
      ctx.fillStyle = 'rgba(232, 224, 206, 0.09)';
      ctx.fillRect(x + 2, 0, 1, S);
    }
    const tex = finalizeTex(c, 3, 2);
    suitTexCache.set(key, tex);
    return tex;
  }

  const sheen = ctx.createLinearGradient(0, 0, S, S);
  sheen.addColorStop(0, 'rgba(255, 215, 165, 0.08)');
  sheen.addColorStop(0.5, 'rgba(0, 0, 0, 0.06)');
  sheen.addColorStop(1, 'rgba(255, 215, 165, 0.09)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, S, S);

  ctx.strokeStyle = 'rgba(255, 235, 200, 0.04)';
  ctx.lineWidth = 1;
  for (let y = 0; y < S; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y);
    ctx.stroke();
  }

  const drawFlower = (cx: number, cy: number, r: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(234, 194, 102, 0.42)';
    ctx.lineWidth = 1.6;
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, a, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(244, 212, 122, 0.52)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(222, 178, 86, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(r * 0.95, r * 0.45, r * 0.42, Math.PI * 0.8, Math.PI * 1.9);
    ctx.stroke();
    ctx.restore();
  };

  drawFlower(64, 64, 20);
  drawFlower(192, 64, 16);
  drawFlower(128, 148, 22);
  drawFlower(32, 216, 17);
  drawFlower(210, 212, 19);

  const tex = finalizeTex(c, 2, 2);
  suitTexCache.set(key, tex);
  return tex;
}

let pleatedShirtTex: THREE.CanvasTexture | null | undefined;
export function getPleatedShirtTexture(): THREE.CanvasTexture | null {
  if (pleatedShirtTex !== undefined) return pleatedShirtTex;
  const res = makeCanvas(128, 128);
  if (!res) {
    pleatedShirtTex = null;
    return null;
  }
  const [c, ctx] = res;
  ctx.fillStyle = '#f6f1e6';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 12) {
    ctx.fillStyle = 'rgba(120, 102, 82, 0.14)';
    ctx.fillRect(x, 0, 2, 128);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 2, 0, 2, 128);
  }
  pleatedShirtTex = finalizeTex(c, 2, 1);
  return pleatedShirtTex;
}

let velvetTex: THREE.CanvasTexture | null | undefined;
export function getChairVelvetTexture(): THREE.CanvasTexture | null {
  if (velvetTex !== undefined) return velvetTex;
  const res = makeCanvas(128, 128);
  if (!res) {
    velvetTex = null;
    return null;
  }
  const [c, ctx] = res;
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
  velvetTex = finalizeTex(c, 1, 1);
  return velvetTex;
}

// ── Merged Shared Geometry Bundle (~3.5× fewer draw calls per character) ──────

export interface CharacterGeometryBundle {
  // Chair (3 draw calls)
  chairWoodMerged: THREE.BufferGeometry;
  chairCushion: THREE.BufferGeometry;
  chairGoldMerged: THREE.BufferGeometry;

  // Male torso & suit (merged per material)
  torsoMale: THREE.BufferGeometry;
  armsMaleMerged: THREE.BufferGeometry;
  cuffsMaleMerged: THREE.BufferGeometry;
  handsMaleMerged: THREE.BufferGeometry;
  shirtMaleMerged: THREE.BufferGeometry;
  lapelPeakMerged: THREE.BufferGeometry;
  lapelShawlMerged: THREE.BufferGeometry;
  bowTieMerged: THREE.BufferGeometry;
  necktieMerged: THREE.BufferGeometry;
  scarfMerged: THREE.BufferGeometry;
  goldMaleBaseMerged: THREE.BufferGeometry;
  goldCaoTienMerged: THREE.BufferGeometry;
  goldDinhLucMerged: THREE.BufferGeometry;

  // Female Qipao & arms/hands (3 draw calls!)
  qipaoMerged: THREE.BufferGeometry;
  armsHandsFemaleMerged: THREE.BufferGeometry;
  goldQipaoMerged: THREE.BufferGeometry;

  // Necks & heads (merged skin parts)
  neckMale: THREE.BufferGeometry;
  neckFemale: THREE.BufferGeometry;
  headSkinMaleMerged: THREE.BufferGeometry;
  headSkinFemaleMerged: THREE.BufferGeometry;

  // Paired blinking eyes (4 draw calls per head instead of 8)
  eyesScleraMale: THREE.BufferGeometry;
  eyesIrisMale: THREE.BufferGeometry;
  eyesGlintMale: THREE.BufferGeometry;
  eyesLidMale: THREE.BufferGeometry;
  eyesScleraFemale: THREE.BufferGeometry;
  eyesIrisFemale: THREE.BufferGeometry;
  eyesGlintFemale: THREE.BufferGeometry;
  eyesLidFemale: THREE.BufferGeometry;

  // Animated eyebrows & lips
  browLeftMale: THREE.BufferGeometry;
  browRightMale: THREE.BufferGeometry;
  browLeftFemale: THREE.BufferGeometry;
  browRightFemale: THREE.BufferGeometry;
  lipsMale: THREE.BufferGeometry;
  lipsFemale: THREE.BufferGeometry;

  // Merged hair & accessories
  hairGentlemanMerged: THREE.BufferGeometry;
  hairBossMerged: THREE.BufferGeometry;
  hairLadyMerged: THREE.BufferGeometry;
  fedoraFeltMerged: THREE.BufferGeometry;
  fedoraBand: THREE.BufferGeometry;
  fedoraPin: THREE.BufferGeometry;
  glassesFrameMerged: THREE.BufferGeometry;
  glassesLensesMerged: THREE.BufferGeometry;
  earringStudsMerged: THREE.BufferGeometry;
  earringPearlsMerged: THREE.BufferGeometry;

  // Merged low-cost spectator geometries (3–4 draw calls per spectator)
  specSuitMerged: THREE.BufferGeometry;
  specGownMerged: THREE.BufferGeometry;
  specMaleShirt: THREE.BufferGeometry;
  specMaleBow: THREE.BufferGeometry;
  specMaleNeck: THREE.BufferGeometry;
  specFemaleSkinBody: THREE.BufferGeometry;
  specFemaleJewelry: THREE.BufferGeometry;
  specHeadMale: THREE.BufferGeometry;
  specHeadFemale: THREE.BufferGeometry;
  specHairMale: THREE.BufferGeometry;
  specHairFemale: THREE.BufferGeometry;
}

let cachedGeos: CharacterGeometryBundle | null = null;

export function getCharacterGeometries(): CharacterGeometryBundle {
  if (cachedGeos) return cachedGeos;

  const fedora = createFedoraGeometries();
  const chair = createSalonChairGeometries();

  // Base building blocks (disposed after merging into static bundles)
  const headMaleRaw = createSculptedHeadGeometry(false);
  const headFemaleRaw = createSculptedHeadGeometry(true);
  const noseMaleRaw = createNoseGeometry(false);
  const noseFemaleRaw = createNoseGeometry(true);
  const earRaw = new THREE.SphereGeometry(0.028, 8, 8);
  earRaw.scale(0.45, 1.05, 0.72);

  const headSkinMaleMerged = mergeParts([
    { geo: headMaleRaw },
    { geo: earRaw, pos: [-0.146, -0.006, -0.006], rot: [0, -0.25, 0.06] },
    { geo: earRaw, pos: [0.146, -0.006, -0.006], rot: [0, 0.25, -0.06] },
    { geo: noseMaleRaw, pos: [0, -0.006, 0.158] },
  ]);
  const headSkinFemaleMerged = mergeParts([
    { geo: headFemaleRaw },
    { geo: earRaw, pos: [-0.135, -0.006, -0.006], rot: [0, -0.25, 0.06] },
    { geo: earRaw, pos: [0.135, -0.006, -0.006], rot: [0, 0.25, -0.06] },
    { geo: noseFemaleRaw, pos: [0, -0.006, 0.146] },
  ]);
  noseMaleRaw.dispose();
  noseFemaleRaw.dispose();
  earRaw.dispose();

  // Paired eyes (shared blink group)
  const scleraRaw = new THREE.SphereGeometry(0.0195, 10, 8);
  const irisRaw = new THREE.CircleGeometry(0.012, 12);
  const glintRaw = new THREE.CircleGeometry(0.0038, 6);
  const lidRaw = new THREE.TorusGeometry(0.0205, 0.004, 5, 10, Math.PI * 0.92);

  const buildPairedEyes = (ex: number, ey: number, ez: number) => ({
    sclera: mergeParts([
      { geo: scleraRaw, pos: [-ex, ey, ez] },
      { geo: scleraRaw, pos: [ex, ey, ez] },
    ]),
    iris: mergeParts([
      { geo: irisRaw, pos: [-ex, ey, ez + 0.0196] },
      { geo: irisRaw, pos: [ex, ey, ez + 0.0196] },
    ]),
    glint: mergeParts([
      { geo: glintRaw, pos: [-ex + 0.0042, ey + 0.0046, ez + 0.0204] },
      { geo: glintRaw, pos: [ex + 0.0042, ey + 0.0046, ez + 0.0204] },
    ]),
    lid: mergeParts([
      { geo: lidRaw, pos: [-ex, ey + 0.002, ez + 0.004], rot: [0.25, 0, 0.04] },
      { geo: lidRaw, pos: [ex, ey + 0.002, ez + 0.004], rot: [0.25, 0, -0.04] },
    ]),
  });

  const maleEyes = buildPairedEyes(0.050, 0.014, 0.137);
  const femaleEyes = buildPairedEyes(0.046, 0.013, 0.128);
  scleraRaw.dispose();
  irisRaw.dispose();
  glintRaw.dispose();
  lidRaw.dispose();

  // Eyebrows, lips, mustache
  const buildBrow = (s: -1 | 1, fem: boolean) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.016, fem ? 0.038 : 0.040, 0.151),
        new THREE.Vector3(s * 0.048, fem ? 0.049 : 0.047, 0.145),
        new THREE.Vector3(s * 0.078, fem ? 0.039 : 0.037, 0.128),
      ],
      6,
      5,
      (t) => (fem ? 0.0046 : 0.0072) * (1 - 0.55 * t * t),
      0.75,
      true,
    );

  const buildMustache = (s: -1 | 1) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.003, -0.041, 0.155),
        new THREE.Vector3(s * 0.025, -0.043, 0.151),
        new THREE.Vector3(s * 0.046, -0.051, 0.139),
      ],
      6,
      5,
      (t) => 0.0062 * (1 - 0.65 * t),
      0.7,
      true,
    );

  const buildLips = (fem: boolean) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(fem ? -0.026 : -0.030, -0.068, 0.143),
        new THREE.Vector3(fem ? -0.011 : -0.013, -0.065, 0.150),
        new THREE.Vector3(0, -0.067, 0.152),
        new THREE.Vector3(fem ? 0.011 : 0.013, -0.065, 0.150),
        new THREE.Vector3(fem ? 0.026 : 0.030, -0.068, 0.143),
      ],
      8,
      6,
      (t) => (fem ? 0.0095 : 0.008) * Math.sin(clamp(t, 0.05, 0.95) * Math.PI),
      0.68,
      true,
    );

  // Hair bundles
  const hairCapMaleRaw = createHairCapGeometry(false);
  const hairCapFemaleRaw = createHairCapGeometry(true);

  const pompadourWave = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.095, 0.115, 0.088),
      new THREE.Vector3(-0.025, 0.188, 0.102),
      new THREE.Vector3(0.055, 0.184, 0.072),
      new THREE.Vector3(0.112, 0.140, -0.015),
      new THREE.Vector3(0.095, 0.085, -0.115),
    ],
    10,
    7,
    (t) => 0.032 + 0.018 * Math.sin(t * Math.PI),
    0.72,
    true,
  );
  const pompadourSide = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.112, 0.125, 0.065),
      new THREE.Vector3(-0.135, 0.095, -0.010),
      new THREE.Vector3(-0.118, 0.050, -0.105),
    ],
    7,
    6,
    (t) => 0.024 + 0.008 * Math.sin(t * Math.PI),
    0.75,
    true,
  );
  const hairGentlemanMerged = mergeParts([
    { geo: hairCapMaleRaw, pos: [0, 0.004, -0.004] },
    { geo: pompadourWave },
    { geo: pompadourSide },
  ]);
  pompadourWave.dispose();
  pompadourSide.dispose();

  const mustL = buildMustache(-1);
  const mustR = buildMustache(1);
  const hairBossMerged = mergeParts([
    { geo: hairCapMaleRaw, pos: [0, 0.002, -0.005] },
    { geo: mustL, pos: [0, 0, 0.010] },
    { geo: mustR, pos: [0, 0, 0.010] },
  ]);
  mustL.dispose();
  mustR.dispose();

  const buildFingerWave = (s: -1 | 1, layer: 1 | 2) => {
    const zOff = layer === 1 ? 0.022 : -0.042;
    const xOut = layer === 1 ? 0.145 : 0.152;
    return createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.082, 0.145, zOff + 0.015),
        new THREE.Vector3(s * (xOut - 0.004), 0.088, zOff + 0.014),
        new THREE.Vector3(s * (xOut + 0.012), 0.018, zOff + 0.006),
        new THREE.Vector3(s * (xOut - 0.004), -0.052, zOff - 0.006),
        new THREE.Vector3(s * (xOut + 0.016), -0.108, zOff - 0.018),
        new THREE.Vector3(s * (xOut - 0.038), -0.138, zOff - 0.036),
      ],
      12,
      7,
      (t) => 0.026 + 0.014 * Math.sin(t * Math.PI) + (t > 0.72 ? 0.010 * (1 - (t - 0.72) / 0.28) : 0),
      0.82,
      true,
    );
  };
  const fwForehead = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.048, 0.168, 0.088),
      new THREE.Vector3(0.022, 0.158, 0.118),
      new THREE.Vector3(0.094, 0.122, 0.102),
      new THREE.Vector3(0.138, 0.068, 0.052),
    ],
    10,
    7,
    (t) => 0.022 + 0.007 * Math.sin(t * Math.PI),
    0.72,
    true,
  );
  const fwL1 = buildFingerWave(-1, 1);
  const fwL2 = buildFingerWave(-1, 2);
  const fwR1 = buildFingerWave(1, 1);
  const fwR2 = buildFingerWave(1, 2);
  const bobBackRaw = new THREE.SphereGeometry(0.146, 12, 10);
  bobBackRaw.scale(1.12, 0.72, 0.90);

  const hairLadyMerged = mergeParts([
    { geo: hairCapFemaleRaw, pos: [0, 0.004, -0.004] },
    { geo: fwForehead },
    { geo: fwL1 },
    { geo: fwL2 },
    { geo: fwR1 },
    { geo: fwR2 },
    { geo: bobBackRaw, pos: [0, -0.072, -0.068] },
  ]);
  const specHairFemale = mergeParts([
    { geo: hairCapFemaleRaw, pos: [0, 0.004, -0.004] },
    { geo: bobBackRaw, pos: [0, -0.068, -0.064] },
  ]);
  fwForehead.dispose();
  fwL1.dispose();
  fwL2.dispose();
  fwR1.dispose();
  fwR2.dispose();
  bobBackRaw.dispose();

  // Torsos, arms & hands
  const torsoMale = createTorsoGeometry(false);
  const torsoFemaleRaw = createTorsoGeometry(true);

  const buildMaleArm = (s: -1 | 1) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.235, 0.335, -0.005),
        new THREE.Vector3(s * 0.295, 0.235, 0.015),
        new THREE.Vector3(s * 0.292, 0.145, 0.060),
        new THREE.Vector3(s * 0.245, 0.188, 0.150),
        new THREE.Vector3(s * 0.192, 0.220, 0.225),
      ],
      12,
      8,
      (t) => THREE.MathUtils.lerp(0.088, 0.052, Math.pow(t, 0.85)),
      0.95,
      true,
    );
  const armLMale = buildMaleArm(-1);
  const armRMale = buildMaleArm(1);
  const armsMaleMerged = mergeParts([{ geo: armLMale }, { geo: armRMale }], true);
  armLMale.dispose();
  armRMale.dispose();

  const buildFemaleArm = (s: -1 | 1) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.185, 0.320, -0.005),
        new THREE.Vector3(s * 0.232, 0.220, 0.018),
        new THREE.Vector3(s * 0.228, 0.142, 0.062),
        new THREE.Vector3(s * 0.188, 0.188, 0.148),
        new THREE.Vector3(s * 0.148, 0.218, 0.218),
      ],
      12,
      8,
      (t) => THREE.MathUtils.lerp(0.052, 0.032, Math.pow(t, 0.85)),
      0.95,
      true,
    );
  const buildQipaoCapSleeve = (s: -1 | 1) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.172, 0.332, -0.005),
        new THREE.Vector3(s * 0.215, 0.278, 0.008),
        new THREE.Vector3(s * 0.232, 0.228, 0.018),
      ],
      7,
      10,
      (t) => THREE.MathUtils.lerp(0.064, 0.054, t),
      0.96,
      true,
    );
  const mandarinCollarRaw = new THREE.CylinderGeometry(0.072, 0.082, 0.072, 16, 1, false);
  const capL = buildQipaoCapSleeve(-1);
  const capR = buildQipaoCapSleeve(1);
  const qipaoMerged = mergeParts(
    [
      { geo: torsoFemaleRaw },
      { geo: mandarinCollarRaw, pos: [0, 0.448, 0.012] },
      { geo: capL },
      { geo: capR },
    ],
    true,
  );
  mandarinCollarRaw.dispose();
  capL.dispose();
  capR.dispose();

  // Hands & cuffs
  const cuffRaw = new THREE.CylinderGeometry(0.048, 0.046, 0.036, 10);
  const cuffsMaleMerged = mergeParts([
    { geo: cuffRaw, pos: [-0.188, 0.222, 0.232], rot: [1.22, 0, -0.48] },
    { geo: cuffRaw, pos: [0.188, 0.222, 0.232], rot: [1.22, 0, 0.48] },
  ]);
  cuffRaw.dispose();

  const handPalmRaw = new THREE.SphereGeometry(0.044, 10, 8);
  handPalmRaw.scale(0.92, 0.56, 1.15);
  const handFingersRaw = new THREE.CapsuleGeometry(0.022, 0.042, 4, 8);
  handFingersRaw.rotateZ(Math.PI / 2);
  handFingersRaw.scale(1.0, 0.75, 0.95);
  const handThumbRaw = new THREE.CapsuleGeometry(0.013, 0.028, 4, 6);

  const buildSingleHand = (s: -1 | 1) =>
    mergeParts([
      { geo: handPalmRaw },
      { geo: handFingersRaw, pos: [0, -0.008, 0.036], rot: [0.35, 0, 0] },
      { geo: handThumbRaw, pos: [-s * 0.032, -0.004, 0.020], rot: [0.45, s * 0.55, s * 0.35] },
    ]);
  const handL = buildSingleHand(-1);
  const handR = buildSingleHand(1);
  handPalmRaw.dispose();
  handFingersRaw.dispose();
  handThumbRaw.dispose();

  const handsMaleMerged = mergeParts([
    { geo: handL, pos: [-0.165, 0.224, 0.258], rot: [0.16, 0.42, 0.12] },
    { geo: handR, pos: [0.165, 0.224, 0.258], rot: [0.16, -0.42, -0.12] },
  ]);

  const armLFem = buildFemaleArm(-1);
  const armRFem = buildFemaleArm(1);
  const armsHandsFemaleMerged = mergeParts([
    { geo: armLFem },
    { geo: armRFem },
    { geo: handL, pos: [-0.132, 0.220, 0.244], rot: [0.16, 0.40, 0.10], scale: 0.82 },
    { geo: handR, pos: [0.132, 0.220, 0.244], rot: [0.16, -0.40, -0.10], scale: 0.82 },
  ]);
  armLFem.dispose();
  armRFem.dispose();
  handL.dispose();
  handR.dispose();

  // Shirt + collars + pocket square
  const shirtPlastronRaw = createShirtPlastronGeometry();
  const buildShirtCollar = (s: -1 | 1) => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.042);
    sh.lineTo(s * 0.048, 0.048);
    sh.lineTo(s * 0.036, 0.004);
    sh.lineTo(s * 0.006, 0.014);
    sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.007, bevelEnabled: false });
  };
  const scL = buildShirtCollar(-1);
  const scR = buildShirtCollar(1);
  const psShape = new THREE.Shape();
  psShape.moveTo(-0.028, 0);
  psShape.lineTo(-0.016, 0.028);
  psShape.lineTo(-0.002, 0.014);
  psShape.lineTo(0.008, 0.034);
  psShape.lineTo(0.024, 0.018);
  psShape.lineTo(0.030, 0);
  psShape.closePath();
  const pocketSquareRaw = new THREE.ExtrudeGeometry(psShape, { depth: 0.006, bevelEnabled: false });

  const shirtMaleMerged = mergeParts(
    [
      { geo: shirtPlastronRaw, pos: [0, 0.21, 0.165], rot: [-0.055, 0, 0] },
      { geo: scL, pos: [-0.005, 0.378, 0.118], rot: [-0.14, 0.42, 0] },
      { geo: scR, pos: [0.005, 0.378, 0.118], rot: [-0.14, -0.42, 0] },
      { geo: pocketSquareRaw, pos: [0.132, 0.215, 0.164], rot: [0, 0.42, -0.14] },
    ],
    true,
  );
  scL.dispose();
  scR.dispose();
  pocketSquareRaw.dispose();

  // Lapels + rolled jacket collar
  const jacketCollarRaw = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.088, 0.365, 0.095),
      new THREE.Vector3(-0.106, 0.435, 0.015),
      new THREE.Vector3(-0.072, 0.452, -0.082),
      new THREE.Vector3(0, 0.458, -0.104),
      new THREE.Vector3(0.072, 0.452, -0.082),
      new THREE.Vector3(0.106, 0.435, 0.015),
      new THREE.Vector3(0.088, 0.365, 0.095),
    ],
    12,
    7,
    (t) => 0.022 + 0.006 * Math.sin(t * Math.PI),
    0.72,
    true,
  );
  const lpPeakL = createLapelGeometry(-1, true);
  const lpPeakR = createLapelGeometry(1, true);
  const lpShawlL = createLapelGeometry(-1, false);
  const lpShawlR = createLapelGeometry(1, false);

  const lapelPeakMerged = mergeParts(
    [
      { geo: jacketCollarRaw },
      { geo: lpPeakL, pos: [-0.010, 0.215, 0.172], rot: [-0.055, 0, -0.06] },
      { geo: lpPeakR, pos: [0.010, 0.215, 0.172], rot: [-0.055, 0, 0.06] },
    ],
    true,
  );
  const lapelShawlMerged = mergeParts([
    { geo: jacketCollarRaw },
    { geo: lpShawlL, pos: [-0.010, 0.215, 0.172], rot: [-0.055, 0, -0.06] },
    { geo: lpShawlR, pos: [0.010, 0.215, 0.172], rot: [-0.055, 0, 0.06] },
  ]);
  jacketCollarRaw.dispose();
  lpPeakL.dispose();
  lpPeakR.dispose();
  lpShawlL.dispose();
  lpShawlR.dispose();

  // Bow tie & necktie
  const bwL = createBowTieWingGeometry(-1);
  const bwR = createBowTieWingGeometry(1);
  const bwK = new THREE.BoxGeometry(0.022, 0.024, 0.022);
  const bowTieMerged = mergeParts([
    { geo: bwL, pos: [-0.005, 0.388, 0.148] },
    { geo: bwR, pos: [0.005, 0.388, 0.148] },
    { geo: bwK, pos: [0, 0.388, 0.154] },
  ]);
  bwL.dispose();
  bwR.dispose();
  bwK.dispose();

  const tieKnotRaw = new THREE.ConeGeometry(0.021, 0.034, 6);
  const tieBladeRaw = createNecktieBladeGeometry();
  const necktieMerged = mergeParts([
    { geo: tieKnotRaw, pos: [0, 0.382, 0.148], rot: [Math.PI, 0, 0] },
    { geo: tieBladeRaw, pos: [0, 0.370, 0.150], rot: [-0.06, 0, 0] },
  ]);
  tieKnotRaw.dispose();
  tieBladeRaw.dispose();

  // Draped ivory silk scarf
  const buildScarfSide = (s: -1 | 1) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * 0.092, 0.425, -0.005),
        new THREE.Vector3(s * 0.122, 0.345, 0.108),
        new THREE.Vector3(s * 0.114, 0.205, 0.182),
        new THREE.Vector3(s * 0.102, 0.045, 0.184),
        new THREE.Vector3(s * 0.092, -0.115, 0.166),
      ],
      12,
      8,
      (t) => 0.034 + 0.009 * Math.sin(t * Math.PI),
      0.86,
      true,
    );
  const scarfCollarRaw = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.088, 0.435, -0.015),
      new THREE.Vector3(-0.055, 0.452, -0.095),
      new THREE.Vector3(0, 0.458, -0.112),
      new THREE.Vector3(0.055, 0.452, -0.095),
      new THREE.Vector3(0.088, 0.435, -0.015),
    ],
    10,
    7,
    () => 0.026,
    0.58,
    true,
  );
  const scarfL = buildScarfSide(-1);
  const scarfR = buildScarfSide(1);
  const scarfMerged = mergeParts([{ geo: scarfCollarRaw }, { geo: scarfL }, { geo: scarfR }]);
  scarfCollarRaw.dispose();
  scarfL.dispose();
  scarfR.dispose();

  // Gold accents per suit/qipao
  const buttonRaw = new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 8);
  const watchChainRaw = createTaperedTubeGeometry(
    [
      new THREE.Vector3(-0.048, 0.055, 0.166),
      new THREE.Vector3(-0.004, 0.018, 0.172),
      new THREE.Vector3(0.048, 0.055, 0.166),
    ],
    8,
    5,
    () => 0.0038,
    1,
    true,
  );
  const tieClipRaw = new THREE.BoxGeometry(0.038, 0.007, 0.012);

  const maleGoldBaseParts: MergePart[] = [
    { geo: buttonRaw, pos: [0, 0.065, 0.164], rot: [Math.PI / 2, 0, 0] },
    { geo: buttonRaw, pos: [0, -0.025, 0.158], rot: [Math.PI / 2, 0, 0] },
    { geo: buttonRaw, pos: [-0.232, 0.220, 0.232], rot: [0, 0, Math.PI / 2] },
    { geo: buttonRaw, pos: [0.232, 0.220, 0.232], rot: [0, 0, Math.PI / 2] },
  ];
  const goldMaleBaseMerged = mergeParts(maleGoldBaseParts);
  const goldCaoTienMerged = mergeParts([...maleGoldBaseParts, { geo: watchChainRaw }]);
  const goldDinhLucMerged = mergeParts([...maleGoldBaseParts, { geo: tieClipRaw, pos: [0.004, 0.264, 0.172] }]);
  const fedoraPin = mergeParts([{ geo: buttonRaw, pos: [0.144, 0.022, 0.035], rot: [0, 0.25, Math.PI / 2] }]);
  buttonRaw.dispose();
  watchChainRaw.dispose();
  tieClipRaw.dispose();

  // Qipao gold embroidery + bangle
  const mandarinTrimRaw = new THREE.TorusGeometry(0.073, 0.0055, 6, 18);
  const qipaoPlacketRaw = createTaperedTubeGeometry(
    [
      new THREE.Vector3(0.0, 0.422, 0.076),
      new THREE.Vector3(0.055, 0.398, 0.110),
      new THREE.Vector3(0.118, 0.352, 0.128),
      new THREE.Vector3(0.168, 0.285, 0.112),
    ],
    10,
    6,
    () => 0.0052,
    1,
    true,
  );
  const frogRaw = new THREE.TorusGeometry(0.0085, 0.0032, 5, 10);
  const bangleRaw = new THREE.TorusGeometry(0.038, 0.007, 6, 14);
  const goldQipaoMerged = mergeParts([
    { geo: mandarinTrimRaw, pos: [0, 0.483, 0.012], rot: [Math.PI / 2, 0, 0] },
    { geo: mandarinTrimRaw, pos: [0, 0.415, 0.012], rot: [Math.PI / 2, 0, 0], scale: [1.11, 1.11, 1] },
    { geo: qipaoPlacketRaw },
    { geo: frogRaw, pos: [0.004, 0.422, 0.082] },
    { geo: frogRaw, pos: [0.068, 0.390, 0.118], rot: [0, 0.32, -0.35] },
    { geo: frogRaw, pos: [0.126, 0.345, 0.131], rot: [0, 0.56, -0.55] },
    { geo: bangleRaw, pos: [0.155, 0.214, 0.205], rot: [0.35, -0.45, 0.2] },
  ]);
  mandarinTrimRaw.dispose();
  qipaoPlacketRaw.dispose();
  frogRaw.dispose();
  bangleRaw.dispose();

  // Glasses & earrings (merged)
  const gRing = new THREE.TorusGeometry(0.037, 0.0042, 6, 18);
  const gLens = new THREE.CircleGeometry(0.035, 14);
  const gBridge = new THREE.TorusGeometry(0.014, 0.0036, 5, 10, Math.PI);
  const gTemple = new THREE.CylinderGeometry(0.0032, 0.0032, 0.145, 5);
  const glassesFrameMerged = mergeParts([
    { geo: gRing, pos: [-0.049, 0.014, 0.166] },
    { geo: gRing, pos: [0.049, 0.014, 0.166] },
    { geo: gBridge, pos: [0, 0.018, 0.166] },
    { geo: gTemple, pos: [-0.089, 0.016, 0.090], rot: [Math.PI / 2, 0, 0.09] },
    { geo: gTemple, pos: [0.089, 0.016, 0.090], rot: [Math.PI / 2, 0, -0.09] },
  ]);
  const glassesLensesMerged = mergeParts([
    { geo: gLens, pos: [-0.049, 0.014, 0.165] },
    { geo: gLens, pos: [0.049, 0.014, 0.165] },
  ]);
  gRing.dispose();
  gLens.dispose();
  gBridge.dispose();
  gTemple.dispose();

  const pearlStudRaw = new THREE.SphereGeometry(0.0065, 6, 6);
  const pearlDropRaw = new THREE.SphereGeometry(0.0125, 8, 8);
  const earringStudsMerged = mergeParts([
    { geo: pearlStudRaw, pos: [-0.141, -0.034, -0.002] },
    { geo: pearlStudRaw, pos: [0.141, -0.034, -0.002] },
  ]);
  const earringPearlsMerged = mergeParts([
    { geo: pearlDropRaw, pos: [-0.141, -0.051, -0.002], scale: [0.82, 1.24, 0.82] },
    { geo: pearlDropRaw, pos: [0.141, -0.051, -0.002], scale: [0.82, 1.24, 0.82] },
  ]);
  pearlStudRaw.dispose();
  pearlDropRaw.dispose();

  const neckMale = new THREE.CylinderGeometry(0.068, 0.086, 0.145, 12);
  const neckFemale = new THREE.CylinderGeometry(0.052, 0.066, 0.145, 12);

  // ── Merged Background Spectator Geometries (3–4 draw calls per spectator) ──
  const specSkirtRaw = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.23, 0.0),
      new THREE.Vector2(0.19, 0.38),
      new THREE.Vector2(0.155, 0.74),
      new THREE.Vector2(0.152, 0.96),
      new THREE.Vector2(0.136, 1.12),
    ],
    14,
  );
  const specLegRaw = new THREE.CylinderGeometry(0.068, 0.052, 1.04, 10);
  const specHemRaw = new THREE.CylinderGeometry(0.186, 0.192, 0.24, 14);
  specHemRaw.scale(1.0, 1.0, 0.68);
  const buildSpecArm = (s: -1 | 1, fem: boolean) =>
    createTaperedTubeGeometry(
      [
        new THREE.Vector3(s * (fem ? 0.155 : 0.205), fem ? 1.44 : 1.46, 0),
        new THREE.Vector3(s * (fem ? 0.180 : 0.235), 1.24, 0.02),
        new THREE.Vector3(s * (fem ? 0.160 : 0.215), fem ? 1.04 : 1.02, 0.055),
      ],
      7,
      6,
      (t) => THREE.MathUtils.lerp(fem ? 0.038 : 0.056, fem ? 0.025 : 0.036, t),
      0.9,
      true,
    );
  const spArmLM = buildSpecArm(-1, false);
  const spArmRM = buildSpecArm(1, false);
  const spArmLF = buildSpecArm(-1, true);
  const spArmRF = buildSpecArm(1, true);

  const specSuitMerged = mergeParts([
    { geo: specLegRaw, pos: [-0.082, 0.52, 0] },
    { geo: specLegRaw, pos: [0.082, 0.52, 0] },
    { geo: specHemRaw, pos: [0, 1.01, 0] },
    { geo: torsoMale, pos: [0, 1.18, 0], scale: 0.82 },
    { geo: spArmLM },
    { geo: spArmRM },
  ]);
  const specGownMerged = mergeParts([
    { geo: specSkirtRaw },
    { geo: torsoFemaleRaw, pos: [0, 1.18, 0], scale: 0.82 },
  ]);
  const specMaleShirt = mergeParts([
    { geo: shirtPlastronRaw, pos: [0, 1.18 + 0.21 * 0.82, 0.162 * 0.82], rot: [-0.055, 0, 0], scale: 0.82 },
  ]);
  const specMaleBow = mergeParts([
    { geo: bowTieMerged, pos: [0, 1.18, 0], scale: 0.82 },
  ]);
  const specMaleNeck = mergeParts([
    { geo: neckMale, pos: [0, 1.18 + 0.485 * 0.82, 0.014 * 0.82], scale: 0.82 },
  ]);
  const specFemaleSkinBody = mergeParts([
    { geo: neckFemale, pos: [0, 1.18 + 0.485 * 0.82, 0.014 * 0.82], scale: 0.82 },
    { geo: spArmLF },
    { geo: spArmRF },
  ]);

  const specSashRaw = new THREE.TorusGeometry(0.132, 0.014, 6, 16);
  specSashRaw.scale(1.0, 0.78, 1.0);
  const specNecklaceRaw = new THREE.TorusGeometry(0.072, 0.008, 6, 14);
  const specFemaleJewelry = mergeParts([
    { geo: specSashRaw, pos: [0, 1.07, 0], rot: [Math.PI / 2, 0, 0] },
    { geo: specNecklaceRaw, pos: [0, 1.18 + 0.425 * 0.82, 0.025 * 0.82], rot: [Math.PI / 2 + 0.18, 0, 0], scale: 0.82 },
  ]);

  specSkirtRaw.dispose();
  specLegRaw.dispose();
  specHemRaw.dispose();
  spArmLM.dispose();
  spArmRM.dispose();
  spArmLF.dispose();
  spArmRF.dispose();
  specSashRaw.dispose();
  specNecklaceRaw.dispose();
  shirtPlastronRaw.dispose();
  torsoFemaleRaw.dispose();

  cachedGeos = {
    chairWoodMerged: chair.woodMerged,
    chairCushion: chair.cushion,
    chairGoldMerged: chair.goldMerged,

    torsoMale,
    armsMaleMerged,
    cuffsMaleMerged,
    handsMaleMerged,
    shirtMaleMerged,
    lapelPeakMerged,
    lapelShawlMerged,
    bowTieMerged,
    necktieMerged,
    scarfMerged,
    goldMaleBaseMerged,
    goldCaoTienMerged,
    goldDinhLucMerged,

    qipaoMerged,
    armsHandsFemaleMerged,
    goldQipaoMerged,

    neckMale,
    neckFemale,
    headSkinMaleMerged,
    headSkinFemaleMerged,

    eyesScleraMale: maleEyes.sclera,
    eyesIrisMale: maleEyes.iris,
    eyesGlintMale: maleEyes.glint,
    eyesLidMale: maleEyes.lid,
    eyesScleraFemale: femaleEyes.sclera,
    eyesIrisFemale: femaleEyes.iris,
    eyesGlintFemale: femaleEyes.glint,
    eyesLidFemale: femaleEyes.lid,

    browLeftMale: buildBrow(-1, false),
    browRightMale: buildBrow(1, false),
    browLeftFemale: buildBrow(-1, true),
    browRightFemale: buildBrow(1, true),
    lipsMale: buildLips(false),
    lipsFemale: buildLips(true),

    hairGentlemanMerged,
    hairBossMerged,
    hairLadyMerged,
    fedoraFeltMerged: fedora.feltMerged,
    fedoraBand: fedora.band,
    fedoraPin,
    glassesFrameMerged,
    glassesLensesMerged,
    earringStudsMerged,
    earringPearlsMerged,

    specSuitMerged,
    specGownMerged,
    specMaleShirt,
    specMaleBow,
    specMaleNeck,
    specFemaleSkinBody,
    specFemaleJewelry,
    specHeadMale: headMaleRaw,
    specHeadFemale: headFemaleRaw,
    specHairMale: hairCapMaleRaw,
    specHairFemale,
  };

  // Dispose unused intermediate feminine cap since it was already baked into hairLadyMerged & specHairFemale
  hairCapFemaleRaw.dispose();

  return cachedGeos;
}

// ── Cached Materials ──────────────────────────────────────────────────────────

const matCache = new Map<string, THREE.Material>();

export function getCachedMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
  const existing = matCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  matCache.set(key, created);
  return created;
}
