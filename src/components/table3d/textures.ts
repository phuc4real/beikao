import * as THREE from 'three';
import { isFaceCard, isRedSuit, SUIT_SYMBOL, type Card } from '@/features/cao';
import type { CardBackDesign } from '@/utils/prefs';

/**
 * Procedural CanvasTextures for the 3D salon table and cards.
 * Cached by key so 52 card faces, 3 Vietnamese card backs, the Greek-key
 * mahogany rail, and the olive-emerald felt are drawn once and reused across
 * rounds with zero external image downloads.
 */

const faceCache = new Map<string, THREE.CanvasTexture>();
const backCache = new Map<CardBackDesign, THREE.CanvasTexture>();
let feltCache: THREE.CanvasTexture | null = null;
let greekKeyCache: THREE.CanvasTexture | null = null;
const greekKeyRepeatCache = new Map<string, THREE.CanvasTexture>();
let woodCache: THREE.CanvasTexture | null = null;
const woodRepeatCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeat?: [number, number]): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** High-DPI playing card front texture (normal ivory or golden-enchanted Cào 9 / Ba Tiên). */
export function getCardFaceTexture(card: Card, golden = false): THREE.CanvasTexture {
  const key = `${card.rank}-${card.suit}-${golden ? 'gold' : 'std'}`;
  const cached = faceCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 716;
  const [c, ctx] = makeCanvas(W, H);

  // Base paper gradient (ivory or molten gold for Cào 9 / Ba Tiên)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (golden) {
    bg.addColorStop(0, '#fffce3');
    bg.addColorStop(0.5, '#f9e194');
    bg.addColorStop(1, '#dfa93f');
  } else {
    bg.addColorStop(0, '#fffefa');
    bg.addColorStop(0.65, '#faf5e8');
    bg.addColorStop(1, '#e8dcc1');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Crisp ink border (The Poker Saint stylized readability)
  ctx.strokeStyle = golden ? '#6e4709' : '#1c130f';
  ctx.lineWidth = 14;
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 34);
  ctx.stroke();

  if (golden) {
    ctx.strokeStyle = 'rgba(255, 250, 215, 0.85)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 24, 24, W - 48, H - 48, 24);
    ctx.stroke();
  }

  const red = isRedSuit(card.suit);
  const ink = red ? '#b82028' : '#1d1715';
  const sym = SUIT_SYMBOL[card.suit];

  // Top-left & bottom-right corner indices
  const drawCorner = (flipped: boolean) => {
    ctx.save();
    if (flipped) {
      ctx.translate(W, H);
      ctx.rotate(Math.PI);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '800 92px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(card.rank, 78, 36);
    ctx.font = '700 72px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(sym, 78, 128);
    ctx.restore();
  };
  drawCorner(false);
  drawCorner(true);

  // Center rank + suit (court cards get an ornate gilt frame)
  const court = isFaceCard(card);
  if (court) {
    ctx.save();
    ctx.fillStyle = red ? 'rgba(184, 32, 40, 0.06)' : 'rgba(29, 23, 21, 0.06)';
    roundRectPath(ctx, 118, 148, W - 236, H - 296, 22);
    ctx.fill();
    ctx.strokeStyle = golden ? '#7a4d09' : ink;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = golden ? 'rgba(122, 77, 9, 0.5)' : 'rgba(217, 178, 94, 0.7)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 132, 162, W - 264, H - 324, 15);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 184px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(card.rank, W / 2, H / 2 - 42);
  ctx.font = '700 124px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(sym, W / 2, H / 2 + 102);

  const tex = finalizeTexture(c);
  faceCache.set(key, tex);
  return tex;
}

/** High-DPI Vietnamese card back textures matching the 3 user-selectable designs. */
export function getCardBackTexture(design: CardBackDesign): THREE.CanvasTexture {
  const cached = backCache.get(design);
  if (cached) return cached;

  const W = 512;
  const H = 716;
  const [c, ctx] = makeCanvas(W, H);

  // Base palette per Vietnamese design
  const bg = ctx.createRadialGradient(W / 2, H * 0.45, 30, W / 2, H / 2, H * 0.7);
  if (design === 'drum') {
    bg.addColorStop(0, '#8d1820');
    bg.addColorStop(0.55, '#5b0c12');
    bg.addColorStop(1, '#260508');
  } else if (design === 'phoenix') {
    bg.addColorStop(0, '#1f4f42');
    bg.addColorStop(0.55, '#12332a');
    bg.addColorStop(1, '#081814');
  } else {
    bg.addColorStop(0, '#2a1f47');
    bg.addColorStop(0.55, '#1a1230');
    bg.addColorStop(1, '#0c0717');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Outer ivory/ink trim + gold double inner frame
  ctx.strokeStyle = '#140806';
  ctx.lineWidth = 14;
  roundRectPath(ctx, 10, 10, W - 20, H - 20, 34);
  ctx.stroke();

  ctx.strokeStyle = '#e7c676';
  ctx.lineWidth = 5;
  roundRectPath(ctx, 28, 28, W - 56, H - 56, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(231, 198, 118, 0.45)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, 44, 44, W - 88, H - 88, 14);
  ctx.stroke();

  // Subtle geometric lattice
  ctx.save();
  ctx.strokeStyle = 'rgba(231, 198, 118, 0.12)';
  ctx.lineWidth = 2;
  for (let y = 76; y < H - 60; y += 44) {
    for (let x = 76; x < W - 60; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, y - 14);
      ctx.lineTo(x + 14, y);
      ctx.lineTo(x, y + 14);
      ctx.lineTo(x - 14, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();

  // Center medallion motif
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.strokeStyle = '#f2d892';
  ctx.fillStyle = '#e7c676';

  if (design === 'drum') {
    // Trống Đồng Đông Sơn 12-ray sun star
    ctx.lineWidth = 4;
    for (const r of [140, 118, 86]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12;
      const r = i % 2 === 0 ? 78 : 30;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (design === 'phoenix') {
    // Stylized Phượng Hoàng golden crest
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 132, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.quadraticCurveTo(46, -68, 0, -118);
      ctx.quadraticCurveTo(-46, -68, 0, -24);
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Hoa Sen 8-petal lotus medallion
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 136, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.ellipse(0, -68, 28, 56, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(242, 216, 146, 0.28)';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#f2d892';
    ctx.fill();
  }
  ctx.restore();

  const tex = finalizeTexture(c);
  backCache.set(design, tex);
  return tex;
}

/** Matte olive-emerald salon felt with crisp white court lines & 3-card slots (The Poker Saint style). */
export function getFeltTexture(): THREE.CanvasTexture {
  if (feltCache) return feltCache;

  const W = 1600;
  const H = 1040;
  const [c, ctx] = makeCanvas(W, H);

  // Warm overhead-lit olive-emerald baize gradient
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.44, 80, W * 0.5, H * 0.5, W * 0.65);
  grad.addColorStop(0, '#6a8d45');
  grad.addColorStop(0.5, '#4b6b30');
  grad.addColorStop(1, '#2b4319');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle woven baize grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < 2400; i++) {
    const x = (i * 97) % W;
    const y = (i * 53 + Math.floor(i / 40) * 13) % H;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp painted cream-white outer court border
  ctx.strokeStyle = 'rgba(248, 243, 228, 0.68)';
  ctx.lineWidth = 6;
  roundRectPath(ctx, 64, 58, W - 128, H - 116, 26);
  ctx.stroke();

  // Inner subtle gold accent line
  ctx.strokeStyle = 'rgba(229, 194, 114, 0.34)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, 82, 76, W - 164, H - 152, 18);
  ctx.stroke();

  // Center subtle medallion ring for the deck shoe
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.strokeStyle = 'rgba(248, 243, 228, 0.26)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 148, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Painted 3-card grid slots along front (player), back, left, and right edges
  const drawThreeSlots = (cx: number, cy: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(250, 246, 236, 0.58)';
    ctx.lineWidth = 4;
    const sw = 104;
    const sh = 144;
    const gap = 18;
    const totalW = sw * 3 + gap * 2;
    for (let i = 0; i < 3; i++) {
      const x = -totalW / 2 + i * (sw + gap);
      roundRectPath(ctx, x, -sh / 2, sw, sh, 10);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawThreeSlots(W / 2, H - 156, 0);
  drawThreeSlots(W / 2, 156, 0);
  drawThreeSlots(164, H / 2, Math.PI / 2);
  drawThreeSlots(W - 164, H / 2, Math.PI / 2);

  feltCache = finalizeTexture(c);
  return feltCache;
}

/** Repeating inlaid mahogany & ivory Greek-key meander rail texture. */
export function getGreekKeyRailTexture(repeatX = 14, repeatY = 1): THREE.CanvasTexture {
  if (!greekKeyCache) {
    const S = 128;
    const [c, ctx] = makeCanvas(S, S);
    // Warm mahogany wood base
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#63301d');
    g.addColorStop(0.5, '#4b2013');
    g.addColorStop(1, '#30120a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // Top & bottom subtle gold inlay edges
    ctx.fillStyle = '#c89e4b';
    ctx.fillRect(0, 4, S, 5);
    ctx.fillRect(0, S - 9, S, 5);

    // Bold ivory Greek-key meander motif
    ctx.strokeStyle = '#f2e7d0';
    ctx.lineWidth = 13;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(6, 24);
    ctx.lineTo(114, 24);
    ctx.lineTo(114, 104);
    ctx.lineTo(28, 104);
    ctx.lineTo(28, 46);
    ctx.lineTo(86, 46);
    ctx.lineTo(86, 82);
    ctx.lineTo(54, 82);
    ctx.lineTo(54, 66);
    ctx.lineTo(66, 66);
    ctx.stroke();

    greekKeyCache = finalizeTexture(c, [repeatX, repeatY]);
  }
  const repeatKey = `${repeatX}x${repeatY}`;
  const cached = greekKeyRepeatCache.get(repeatKey);
  if (cached) return cached;
  const cloned = greekKeyCache.clone();
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.needsUpdate = true;
  greekKeyRepeatCache.set(repeatKey, cloned);
  return cloned;
}

/** Rich dark mahogany wood grain texture for salon walls & floor planks. */
export function getMahoganyWoodTexture(repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  if (!woodCache) {
    const S = 256;
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#2d100c';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(95, 36, 20, 0.24)' : 'rgba(14, 4, 4, 0.28)';
      ctx.fillRect(0, (i * S) / 48, S, 3);
    }
    ctx.strokeStyle = 'rgba(12, 3, 3, 0.55)';
    ctx.lineWidth = 3;
    for (let y = 0; y < S; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    woodCache = finalizeTexture(c, [repeatX, repeatY]);
  }
  const repeatKey = `${repeatX}x${repeatY}`;
  const cached = woodRepeatCache.get(repeatKey);
  if (cached) return cached;
  const cloned = woodCache.clone();
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.needsUpdate = true;
  woodRepeatCache.set(repeatKey, cloned);
  return cloned;
}

let sheenCache: THREE.CanvasTexture | null = null;

/** Diagonal white-gold specular sheen gradient swept across freshly flipped 3D cards. */
export function getSheenTexture(): THREE.CanvasTexture {
  if (sheenCache) return sheenCache;
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0.0, 'rgba(255, 250, 220, 0)');
  grad.addColorStop(0.38, 'rgba(255, 250, 220, 0)');
  grad.addColorStop(0.5, 'rgba(255, 245, 195, 0.92)');
  grad.addColorStop(0.62, 'rgba(255, 232, 140, 0)');
  grad.addColorStop(1.0, 'rgba(255, 250, 220, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  sheenCache = finalizeTexture(c);
  sheenCache.wrapS = THREE.ClampToEdgeWrapping;
  sheenCache.wrapT = THREE.ClampToEdgeWrapping;
  return sheenCache;
}
