import * as THREE from 'three';

/**
 * 3D table dimensions & dynamic seat coordinates (world units = meters).
 * Felt top sits at y = 0. The local player sits at +Z looking toward -Z.
 * Opponents arrange smoothly around the 3 outer edges (left → far back → right)
 * so 2-player duels, iconic 4-player square Poker Saint setups, and crowded
 * up-to-16-player Bài Cào tables all frame cleanly.
 */

export const TABLE_W = 4.6;
export const TABLE_D = 3.2;
export const FELT_W = 4.0;
export const FELT_D = 2.6;
export const RAIL_W = 0.3;

export const CARD_W = 0.34;
export const CARD_H = 0.476;
export const CARD_T = 0.008;

export interface Seat3DPose {
  /** Character torso/chair position just outside the table rail. */
  seatPos: [number, number, number];
  /** Felt position where the seat's 3 dealt cards rest. */
  cardsPos: [number, number, number];
  /** Felt position where the seat's towering casino plaque stack sits. */
  plaquePos: [number, number, number];
  /** Yaw rotation (radians) facing inward toward the center of the table. */
  yaw: number;
  /** Scale factor for compact layouts when >6 opponents share the table. */
  scale: number;
}

/**
 * Place `n` opponents around the table's left, far, and right edges.
 * - n=1: directly across (head-to-head duel)
 * - n=2: far-left and far-right
 * - n=3: classic 4-player square (left, across, right — The Poker Saint layout)
 * - n>=4: smooth horseshoe perimeter around the left → back → right sides
 */
export function seat3DPose(index: number, count: number): Seat3DPose {
  if (count <= 0) {
    return { seatPos: [0, 0, -2.05], cardsPos: [0, 0.012, -0.95], plaquePos: [0.62, 0, -0.82], yaw: 0, scale: 1 };
  }

  // Iconic 4-player square formation (1 opponent on each of left, back, right)
  if (count === 3) {
    const presets: Array<{ x: number; z: number; cx: number; cz: number; px: number; pz: number; yaw: number }> = [
      { x: -2.62, z: -0.05, cx: -1.48, cz: -0.05, px: -1.32, pz: 0.56, yaw: Math.PI / 2 },
      { x: 0, z: -1.96, cx: 0, cz: -0.96, px: 0.68, pz: -0.86, yaw: 0 },
      { x: 2.62, z: -0.05, cx: 1.48, cz: -0.05, px: 1.32, pz: 0.56, yaw: -Math.PI / 2 },
    ];
    const p = presets[index] ?? presets[1]!;
    return {
      seatPos: [p.x, 0, p.z],
      cardsPos: [p.cx, 0.012, p.cz],
      plaquePos: [p.px, 0, p.pz],
      yaw: p.yaw,
      scale: 1,
    };
  }

  // Parametric arc from left (+0.15 rad) over the far back (-PI/2) to right (PI - 0.15 rad)
  const startDeg = count === 1 ? 90 : count === 2 ? 52 : 172;
  const endDeg = count === 1 ? 90 : count === 2 ? 128 : 8;
  const t = count === 1 ? 0.5 : (index + 0.5) / count;
  const deg = startDeg + (endDeg - startDeg) * t;
  const rad = (deg * Math.PI) / 180;

  // Superellipse-like clamp so seats hug the rounded rectangular salon table cleanly
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = cos * 2.62;
  const sz = -sin * 1.98;

  // Cards sit inside the felt edge along the same inward ray
  const cx = cos * 1.52;
  const cz = -sin * 0.96;

  // Plaques sit slightly to the seat's right side on the felt
  const yaw = Math.atan2(-sx, -sz);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const plaqueOffset = count > 6 ? 0.36 : 0.54;
  const px = cx * 0.86 + rightX * plaqueOffset;
  const pz = cz * 0.86 + rightZ * plaqueOffset;

  const scale = count <= 4 ? 1 : count <= 8 ? 0.82 : 0.68;

  return {
    seatPos: [sx, 0, sz],
    cardsPos: [cx, 0.012, cz],
    plaquePos: [px, 0, pz],
    yaw,
    scale,
  };
}

export interface Dealer3DPose {
  /** Standing position of the 2D female croupier outside the mahogany rail. */
  dealerPos: [number, number, number];
  /** Felt position of the 3D DeckShoe right in front of the dealer's hands. */
  deckPos: [number, number, number];
  /** Base yaw (radians) facing inward across the green felt. */
  yaw: number;
  /** Subtle scale adjustment when standing behind crowded tables. */
  scale: number;
}

/**
 * Adaptive standing station for the 1930s Shanghai female croupier so she never
 * collides with seated players or nameplates at any table size (1–16 players):
 * - 0 or 2 opponents: center-back is empty → she takes center stage under the window arch.
 * - 1 or 3 opponents (classic 4-player Poker Saint square): center-back is taken →
 *   she stands at the wide-open back-left rail corner with the deck directly in front of her.
 * - 4+ opponents: she stands elevated just behind the far-back horseshoe overseeing the table.
 */
export function dealer3DPose(opponentCount: number, isRua: boolean): Dealer3DPose {
  if (opponentCount === 0 || opponentCount === 2) {
    return {
      dealerPos: [0, 0, -1.94],
      deckPos: isRua ? [-0.46, 0, -0.78] : [0, 0, -0.82],
      yaw: 0,
      scale: 1,
    };
  }
  if (opponentCount === 1 || opponentCount === 3) {
    return {
      dealerPos: [-1.42, 0, -1.86],
      deckPos: [-0.94, 0, -0.90],
      yaw: 0.48,
      scale: 1,
    };
  }
  return {
    dealerPos: [0, 0.16, -2.54],
    deckPos: isRua ? [-0.46, 0, -0.02] : [0, 0, -0.02],
    yaw: 0,
    scale: 1.04,
  };
}

/** Distinct 1930s tuxedo suit colors per seat index (inspired by The Poker Saint). */
const TUXEDO_COLORS = ['#19181c', '#e6dfd0', '#63151e', '#5a7896', '#1e4a38', '#3c2a4d', '#734a22', '#2b3340'];

export function tuxedoColor(seatIndex: number): string {
  return TUXEDO_COLORS[Math.abs(seatIndex) % TUXEDO_COLORS.length]!;
}

/**
 * Build a BoxGeometry with consolidated material groups so cards & deck wafers
 * issue 2–3 WebGL draw calls instead of 6 (Three.js splits each box face into
 * a separate draw call even when 4–5 faces share the same edge material!).
 *
 * BoxGeometry face order: 0:+x, 1:-x, 2:+y, 3:-y, 4:+z, 5:-z (6 indices each).
 */
export function createGroupedBoxGeometry(
  w: number,
  h: number,
  d: number,
  faceToMaterialIndex: readonly [number, number, number, number, number, number],
): THREE.BufferGeometry {
  const src = new THREE.BoxGeometry(w, h, d);
  const srcIdx = src.getIndex()!;
  const groupedIndices: number[][] = [];

  for (let face = 0; face < 6; face++) {
    const matIdx = faceToMaterialIndex[face]!;
    if (!groupedIndices[matIdx]) groupedIndices[matIdx] = [];
    const base = face * 6;
    for (let k = 0; k < 6; k++) {
      groupedIndices[matIdx]!.push(srcIdx.getX(base + k));
    }
  }

  const flat: number[] = [];
  src.clearGroups();
  for (let matIdx = 0; matIdx < groupedIndices.length; matIdx++) {
    const bucket = groupedIndices[matIdx];
    if (!bucket || bucket.length === 0) continue;
    src.addGroup(flat.length, bucket.length, matIdx);
    for (let i = 0; i < bucket.length; i++) flat.push(bucket[i]!);
  }
  src.setIndex(flat);
  return src;
}
