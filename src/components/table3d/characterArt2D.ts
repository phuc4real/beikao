import * as THREE from 'three';
import { getCharacterPalette, type CharacterPalette, type CharacterPersona } from './characterAssets';

export type FaceExpression = 'neutral' | 'focused' | 'happy' | 'defeated' | 'shocked';

const spriteCache = new Map<string, THREE.CanvasTexture | null>();

/**
 * Render a crisp, high-DPI (512×600) transparent 2D human-silhouette character
 * illustration in 1930s Shanghai Art Deco / painterly noir comic style:
 * - True human silhouette (head, hair/fedora, neck, shoulders, torso, arms, hands)
 *   with ZERO picture frame and ZERO background — sits naturally in the 3D chair.
 * - Distinct anatomy, attire & accessories for Cao Tiến, Hứa Văn Cường,
 *   Phùng Trình Trình, and Đinh Lực.
 * - Live facial expressions (neutral, focused, happy, defeated, shocked).
 */
export function getCharacter2DSpriteTexture(
  persona: CharacterPersona,
  name: string,
  seatIndex: number,
  expression: FaceExpression = 'neutral',
): THREE.CanvasTexture | null {
  const palette = getCharacterPalette(persona, name, seatIndex);
  const key = `${persona}-${palette.suit}-${palette.tie}-${expression}`;
  if (spriteCache.has(key)) return spriteCache.get(key)!;

  if (typeof document === 'undefined') {
    spriteCache.set(key, null);
    return null;
  }

  const W = 512;
  const H = 780;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) {
    spriteCache.set(key, null);
    return null;
  }

  ctx.clearRect(0, 0, W, H);

  // Draw the character onto an offscreen canvas first so we can add a subtle
  // warm golden chandelier rim-glow behind the exact human silhouette!
  const fg = document.createElement('canvas');
  fg.width = W;
  fg.height = H;
  const g = fg.getContext('2d')!;

  if (persona === 'phung_trinh_trinh') {
    drawPhungTrinhTrinh(g, palette, expression);
  } else {
    drawGentleman(g, persona, palette, expression);
  }

  // Soft warm salon rim backlight around the human silhouette (never a frame!)
  ctx.save();
  ctx.shadowColor = 'rgba(255, 224, 150, 0.36)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = -2;
  ctx.drawImage(fg, 0, 0);
  ctx.restore();

  // Crisp final pass on top
  ctx.drawImage(fg, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  spriteCache.set(key, tex);
  return tex;
}

// ── Shared Painterly Helpers ──────────────────────────────────────────────────

const INK = '#160b09';

function strokeInk(ctx: CanvasRenderingContext2D, width = 4.5): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function makeSkinGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  botY: number,
  baseHex: string,
  warmShadow: string,
): CanvasGradient {
  const grad = ctx.createLinearGradient(cx - 55, topY, cx + 65, botY);
  grad.addColorStop(0, '#f7d8bc');
  grad.addColorStop(0.38, baseHex);
  grad.addColorStop(1, warmShadow);
  return grad;
}

function drawEyesAndBrows(
  ctx: CanvasRenderingContext2D,
  cx: number,
  eyeY: number,
  sep: number,
  feminine: boolean,
  expr: FaceExpression,
  hairColor: string,
): void {
  const eyeW = feminine ? 19 : 18;
  const eyeH =
    expr === 'shocked'
      ? feminine ? 14 : 13
      : expr === 'focused'
        ? feminine ? 8 : 7.5
        : expr === 'defeated'
          ? 7.5
          : feminine ? 11.5 : 10;

  for (const s of [-1, 1] as const) {
    const ex = cx + s * sep;

    // Soft orbital shading
    ctx.save();
    ctx.fillStyle = 'rgba(115, 58, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - 2, eyeW + 4, eyeH + 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Almond eye sclera
    ctx.fillStyle = '#faf3e8';
    ctx.beginPath();
    ctx.moveTo(ex - eyeW, eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - eyeH * 1.15, ex + eyeW, eyeY);
    ctx.quadraticCurveTo(ex, eyeY + eyeH * 0.95, ex - eyeW, eyeY + 1);
    ctx.closePath();
    ctx.fill();

    // Clip iris inside eye
    ctx.save();
    ctx.clip();
    const irisR = expr === 'shocked' ? 7.2 : feminine ? 8.8 : 8.2;
    const irisY = expr === 'defeated' ? eyeY + 2.5 : eyeY + 0.5;
    const irisGrad = ctx.createRadialGradient(ex - 2, irisY - 2, 1, ex, irisY, irisR);
    irisGrad.addColorStop(0, '#4a2b1c');
    irisGrad.addColorStop(0.55, '#1e120d');
    irisGrad.addColorStop(1, '#0d0705');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, irisY, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#080403';
    ctx.beginPath();
    ctx.arc(ex, irisY, irisR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Bright anime/oil-painting specular catchlights
    ctx.fillStyle = '#fffcf2';
    ctx.beginPath();
    ctx.arc(ex - 3.2, irisY - 3, 2.7, 0, Math.PI * 2);
    ctx.arc(ex + 3.4, irisY + 2.2, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp upper eyelid / winged liner
    ctx.strokeStyle = INK;
    ctx.lineWidth = feminine ? 4.2 : 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - eyeW - (feminine && s === -1 ? 4 : 0), eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - eyeH * 1.18, ex + eyeW + (feminine && s === 1 ? 4 : 0), eyeY - (feminine ? 2 : 0));
    ctx.stroke();

    // Delicate lower lash hint
    ctx.strokeStyle = 'rgba(42, 18, 12, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - eyeW * 0.7, eyeY + 2.5);
    ctx.quadraticCurveTo(ex, eyeY + eyeH * 0.85, ex + eyeW * 0.7, eyeY + 2);
    ctx.stroke();

    // Expressive sculpted eyebrows
    const browBaseY = eyeY - (feminine ? 20 : 19);
    let innerDy = 0;
    let outerDy = 0;
    if (expr === 'focused') {
      innerDy = 5;
      outerDy = -3;
    } else if (expr === 'happy') {
      innerDy = -4;
      outerDy = -3;
    } else if (expr === 'shocked') {
      innerDy = -8;
      outerDy = -6;
    } else if (expr === 'defeated') {
      innerDy = -3;
      outerDy = 5;
    }

    ctx.strokeStyle = hairColor;
    ctx.lineWidth = feminine ? 4.4 : 6.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - s * (eyeW * 0.85), browBaseY + innerDy);
    ctx.quadraticCurveTo(ex, browBaseY - (feminine ? 6 : 4) + (innerDy + outerDy) * 0.35, ex + s * (eyeW * 1.15), browBaseY + 2 + outerDy);
    ctx.stroke();
    ctx.restore();
  }
}

function drawNoseAndMouth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  noseY: number,
  mouthY: number,
  feminine: boolean,
  lipColor: string,
  expr: FaceExpression,
): void {
  // Subtle sculpted nose bridge highlight + shadow tip
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 238, 218, 0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 1.5, noseY - 22);
  ctx.lineTo(cx - 2.5, noseY + 4);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(110, 56, 36, 0.58)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx + 3, noseY - 16);
  ctx.quadraticCurveTo(cx + 6, noseY + 3, cx + 2, noseY + 9);
  ctx.quadraticCurveTo(cx - 3, noseY + 12, cx - 7, noseY + 8);
  ctx.stroke();

  // Warm soft cheek blush
  ctx.fillStyle = feminine ? 'rgba(204, 72, 78, 0.22)' : 'rgba(176, 86, 62, 0.13)';
  ctx.beginPath();
  ctx.ellipse(cx - 36, noseY + 6, 18, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 36, noseY + 6, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mouth by expression
  if (expr === 'shocked') {
    ctx.fillStyle = '#4a1418';
    ctx.strokeStyle = lipColor;
    ctx.lineWidth = feminine ? 4 : 3;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 3, feminine ? 10 : 11, feminine ? 12 : 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'happy') {
    // Confident joyful grin
    ctx.fillStyle = '#f8f2e8';
    ctx.strokeStyle = feminine ? lipColor : '#4f281c';
    ctx.lineWidth = feminine ? 4.2 : 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 22, mouthY - 1);
    ctx.quadraticCurveTo(cx, mouthY + 4, cx + 22, mouthY - 1);
    ctx.quadraticCurveTo(cx, mouthY + 18, cx - 22, mouthY - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'defeated') {
    ctx.strokeStyle = feminine ? lipColor : '#5e3124';
    ctx.lineWidth = feminine ? 4.5 : 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 17, mouthY + 6);
    ctx.quadraticCurveTo(cx, mouthY - 3, cx + 17, mouthY + 6);
    ctx.stroke();
  } else {
    // Classic 1930s poised smile / focused calm line
    const curve = expr === 'focused' ? 1 : 6;
    if (feminine) {
      // Full painted crimson lips with Cupid's bow
      ctx.fillStyle = lipColor;
      ctx.beginPath();
      ctx.moveTo(cx - 19, mouthY + 1);
      ctx.quadraticCurveTo(cx - 7, mouthY - 6, cx, mouthY - 2);
      ctx.quadraticCurveTo(cx + 7, mouthY - 6, cx + 19, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + 9 + curve * 0.4, cx - 19, mouthY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(84, 12, 18, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 17, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + 2 + curve * 0.3, cx + 17, mouthY + 1);
      ctx.stroke();
      // Lip gloss highlight
      ctx.fillStyle = 'rgba(255, 224, 215, 0.48)';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 4.5, 6, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#5c2f22';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 18, mouthY + 1);
      ctx.quadraticCurveTo(cx, mouthY + curve, cx + 20, mouthY - 1);
      ctx.stroke();
      // Subtle lower lip shadow
      ctx.strokeStyle = 'rgba(110, 56, 38, 0.32)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 9, mouthY + 8);
      ctx.quadraticCurveTo(cx, mouthY + 10, cx + 9, mouthY + 8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPoisedHands(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  sep: number,
  skinColor: string,
  feminine: boolean,
  hasGoldenCard = false,
): void {
  const sScale = feminine ? 0.84 : 1.0;

  for (const s of [-1, 1] as const) {
    const hx = cx + s * sep;
    ctx.save();
    ctx.translate(hx, y);
    ctx.scale(s * sScale, sScale);

    // Subtle golden playing card held gracefully in Cao Tiến's right hand!
    if (hasGoldenCard && s === 1) {
      ctx.save();
      ctx.translate(-12, -26);
      ctx.rotate(-0.24);
      const cardGrad = ctx.createLinearGradient(-22, -32, 22, 32);
      cardGrad.addColorStop(0, '#fff3c0');
      cardGrad.addColorStop(0.5, '#e8bc58');
      cardGrad.addColorStop(1, '#a9741c');
      ctx.fillStyle = cardGrad;
      ctx.beginPath();
      ctx.roundRect(-22, -32, 44, 64, 5);
      ctx.fill();
      strokeInk(ctx, 3);
      ctx.strokeStyle = '#683f08';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-16, -26, 32, 52);
      ctx.restore();
    }

    // Painterly poised hand resting along the table edge
    const hGrad = ctx.createLinearGradient(-24, -18, 24, 24);
    hGrad.addColorStop(0, '#f6d6b8');
    hGrad.addColorStop(0.55, skinColor);
    hGrad.addColorStop(1, '#ad7856');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.moveTo(-26, 10);
    ctx.quadraticCurveTo(-24, -14, -4, -16);
    ctx.quadraticCurveTo(18, -17, 28, -2);
    ctx.quadraticCurveTo(32, 12, 18, 20);
    ctx.quadraticCurveTo(-4, 24, -26, 10);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.8);

    // Finger contour lines
    ctx.strokeStyle = 'rgba(72, 32, 18, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -11);
    ctx.quadraticCurveTo(14, -6, 18, 6);
    ctx.moveTo(-6, -10);
    ctx.quadraticCurveTo(4, -4, 8, 10);
    ctx.stroke();

    ctx.restore();
  }
}

// ── 1930s Shanghai Gentlemen (Cao Tiến / Hứa Văn Cường / Đinh Lực) ───────────

function drawGentleman(
  ctx: CanvasRenderingContext2D,
  persona: CharacterPersona,
  p: CharacterPalette,
  expr: FaceExpression,
): void {
  const cx = 256;
  const isBoss = persona === 'dinh_luc';
  const hasScarf = persona === 'hua_van_cuong';
  const isCaoTien = persona === 'cao_tien';

  // 1. Tailored Broad-Shoulder Suit Torso, Sleeves & Seated Lower Coat/Lap
  ctx.save();
  const suitGrad = ctx.createLinearGradient(cx - 170, 310, cx + 170, 765);
  suitGrad.addColorStop(0, p.suit);
  suitGrad.addColorStop(0.55, p.suit);
  suitGrad.addColorStop(1, '#08080b');

  // Seated lap / trousers base extending deep into the armchair seat (prevents floating on camera orbit)
  ctx.fillStyle = '#0e0d11';
  ctx.beginPath();
  ctx.moveTo(cx - 138, 610);
  ctx.quadraticCurveTo(cx - 166, 680, cx - 154, 766);
  ctx.quadraticCurveTo(cx, 776, cx + 154, 766);
  ctx.quadraticCurveTo(cx + 166, 680, cx + 138, 610);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.5);

  // Subtle center trouser seam & seated shadow fold
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, 668);
  ctx.lineTo(cx, 768);
  ctx.stroke();

  // Tailored suit coat extending naturally past the waist down onto the seated thighs
  ctx.beginPath();
  ctx.moveTo(cx - 72, 304); // left trapezius
  ctx.quadraticCurveTo(cx - 152, 316, cx - 174, 368); // left tailored shoulder
  ctx.quadraticCurveTo(cx - 216, 458, cx - 196, 566); // left elbow/sleeve
  ctx.quadraticCurveTo(cx - 172, 594, cx - 140, 598); // under left arm
  ctx.quadraticCurveTo(cx - 146, 664, cx - 134, 722); // left lower suit coat hem
  ctx.quadraticCurveTo(cx - 64, 738, cx, 712); // jacket center vent
  ctx.quadraticCurveTo(cx + 64, 738, cx + 134, 722); // right lower suit coat hem
  ctx.quadraticCurveTo(cx + 146, 664, cx + 140, 598); // under right arm
  ctx.quadraticCurveTo(cx + 172, 594, cx + 196, 566); // right sleeve
  ctx.quadraticCurveTo(cx + 216, 458, cx + 174, 368); // right shoulder
  ctx.quadraticCurveTo(cx + 152, 316, cx + 72, 304);
  ctx.closePath();
  ctx.fillStyle = suitGrad;
  ctx.fill();

  // Clip pinstripe or wool twill texture cleanly inside the suit silhouette
  ctx.save();
  ctx.clip();
  if (p.hasPinstripe) {
    ctx.strokeStyle = 'rgba(235, 228, 212, 0.24)';
    ctx.lineWidth = 2.2;
    for (let x = cx - 210; x <= cx + 210; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 290);
      ctx.lineTo(x, 740);
      ctx.stroke();
    }
  }
  // Shoulder warm overhead light highlight
  const shLight = ctx.createLinearGradient(cx, 295, cx, 420);
  shLight.addColorStop(0, 'rgba(255, 232, 180, 0.22)');
  shLight.addColorStop(1, 'rgba(255, 232, 180, 0)');
  ctx.fillStyle = shLight;
  ctx.fillRect(cx - 220, 295, 440, 130);

  // Lower coat seated shadow vignette
  const lowShade = ctx.createLinearGradient(cx, 580, cx, 740);
  lowShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  lowShade.addColorStop(1, 'rgba(0, 0, 0, 0.52)');
  ctx.fillStyle = lowShade;
  ctx.fillRect(cx - 220, 580, 440, 165);

  // Inner arm fold shadows separating sleeves from torso
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx - 134, 412);
  ctx.quadraticCurveTo(cx - 142, 488, cx - 122, 584);
  ctx.moveTo(cx + 134, 412);
  ctx.quadraticCurveTo(cx + 142, 488, cx + 122, 584);
  ctx.stroke();

  // Jacket lower side pocket welts
  ctx.strokeStyle = 'rgba(255, 238, 200, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 114, 646);
  ctx.lineTo(cx - 56, 650);
  ctx.moveTo(cx + 56, 650);
  ctx.lineTo(cx + 114, 646);
  ctx.stroke();
  ctx.restore();

  // Crisp outer ink outline on jacket
  strokeInk(ctx, 5);

  // 2. Crisp White Pleated Dress Shirt V-Opening
  ctx.fillStyle = '#f6f0e4';
  ctx.beginPath();
  ctx.moveTo(cx - 50, 304);
  ctx.lineTo(cx + 50, 304);
  ctx.lineTo(cx + 28, 510);
  ctx.lineTo(cx, 540);
  ctx.lineTo(cx - 28, 510);
  ctx.closePath();
  ctx.fill();
  // Subtle shirt pleats
  ctx.strokeStyle = 'rgba(130, 112, 92, 0.25)';
  ctx.lineWidth = 2;
  for (let x = cx - 26; x <= cx + 26; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, 320);
    ctx.lineTo(x, 515);
    ctx.stroke();
  }
  strokeInk(ctx, 3);

  // 3. Sculpted Satin / Peak Jacket Lapels
  for (const s of [-1, 1] as const) {
    ctx.save();
    ctx.fillStyle = isBoss ? p.suit : '#0d0d12';
    ctx.beginPath();
    ctx.moveTo(cx, 516);
    ctx.lineTo(cx + s * 46, 306);
    ctx.lineTo(cx + s * 68, 316);
    if (!hasScarf) {
      // Wide 1930s peaked lapel
      ctx.lineTo(cx + s * 60, 344);
      ctx.lineTo(cx + s * 96, 356);
      ctx.lineTo(cx + s * 56, 462);
    } else {
      ctx.quadraticCurveTo(cx + s * 92, 378, cx + s * 54, 466);
    }
    ctx.lineTo(cx + s * 10, 524);
    ctx.closePath();
    ctx.fill();
    // Subtle satin specular edge
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    strokeInk(ctx, 3.6);
    ctx.restore();
  }

  // Folded White Silk Pocket Square on left chest
  ctx.fillStyle = '#faf5ea';
  ctx.beginPath();
  ctx.moveTo(cx + 68, 428);
  ctx.lineTo(cx + 80, 408);
  ctx.lineTo(cx + 90, 418);
  ctx.lineTo(cx + 102, 405);
  ctx.lineTo(cx + 112, 424);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.6);

  // Gold waistcoat buttons & Cao Tiến's pocket watch chain
  ctx.fillStyle = '#f0cc72';
  for (const by of [525, 558]) {
    ctx.beginPath();
    ctx.arc(cx, by, 5.5, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2);
  }
  if (isCaoTien) {
    ctx.strokeStyle = '#edd07c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 56, 540);
    ctx.quadraticCurveTo(cx, 566, cx + 56, 540);
    ctx.stroke();
  }

  // 4. Anatomical Neck & Shirt Collar
  const neckGrad = makeSkinGradient(ctx, cx, 250, 336, p.skin, '#a77452');
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 34, 248);
  ctx.lineTo(cx + 34, 248);
  ctx.lineTo(cx + 42, 326);
  ctx.quadraticCurveTo(cx, 344, cx - 42, 326);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.6);

  // Under-chin cast shadow on neck
  ctx.fillStyle = 'rgba(72, 30, 14, 0.36)';
  ctx.beginPath();
  ctx.ellipse(cx, 276, 36, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp Shirt Collar Points
  ctx.fillStyle = '#fbf7ee';
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 42, 294);
    ctx.lineTo(cx + s * 48, 328);
    ctx.lineTo(cx + s * 10, 344);
    ctx.lineTo(cx + s * 6, 318);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3);
  }

  // 5. Neckwear: Burgundy Silk Necktie (Đinh Lực) or 3D Bow Tie
  if (isBoss) {
    const tieGrad = ctx.createLinearGradient(cx - 18, 332, cx + 18, 505);
    tieGrad.addColorStop(0, '#a01d2c');
    tieGrad.addColorStop(0.5, p.tie);
    tieGrad.addColorStop(1, '#480a12');
    ctx.fillStyle = tieGrad;
    // Tie blade
    ctx.beginPath();
    ctx.moveTo(cx - 10, 352);
    ctx.lineTo(cx + 10, 352);
    ctx.lineTo(cx + 20, 488);
    ctx.lineTo(cx, 514);
    ctx.lineTo(cx - 20, 488);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.2);
    // Windsor knot
    ctx.beginPath();
    ctx.moveTo(cx - 16, 328);
    ctx.lineTo(cx + 16, 328);
    ctx.lineTo(cx + 11, 356);
    ctx.lineTo(cx - 11, 356);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 3.2);
    // Gold tie clip
    ctx.fillStyle = '#f2d075';
    ctx.fillRect(cx - 4, 424, 24, 6);
    strokeInk(ctx, 1.8);
  } else {
    ctx.fillStyle = '#141115';
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx, 334);
      ctx.quadraticCurveTo(cx + s * 22, 318, cx + s * 36, 322);
      ctx.quadraticCurveTo(cx + s * 40, 338, cx + s * 34, 352);
      ctx.quadraticCurveTo(cx + s * 18, 352, cx, 342);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3);
    }
    ctx.beginPath();
    ctx.roundRect(cx - 9, 328, 18, 19, 4);
    ctx.fill();
    strokeInk(ctx, 2.8);
  }

  // Hứa Văn Cường's signature flowing ivory silk scarf draped smoothly over lapels & lower coat
  if (hasScarf) {
    const scarfGrad = ctx.createLinearGradient(cx - 90, 300, cx + 90, 650);
    scarfGrad.addColorStop(0, '#fcf8ef');
    scarfGrad.addColorStop(0.55, '#ede2cc');
    scarfGrad.addColorStop(1, '#c4b496');
    ctx.fillStyle = scarfGrad;
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 38, 294);
      ctx.quadraticCurveTo(cx + s * 78, 318, cx + s * 96, 386);
      ctx.quadraticCurveTo(cx + s * 102, 510, cx + s * 78, 642);
      ctx.quadraticCurveTo(cx + s * 56, 654, cx + s * 38, 636);
      ctx.quadraticCurveTo(cx + s * 56, 515, cx + s * 52, 392);
      ctx.quadraticCurveTo(cx + s * 46, 336, cx + s * 26, 312);
      ctx.closePath();
      ctx.fill();
      strokeInk(ctx, 3.6);

      // Soft silk drapery fold lines
      ctx.strokeStyle = 'rgba(130, 108, 78, 0.42)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + s * 66, 348);
      ctx.quadraticCurveTo(cx + s * 76, 475, cx + s * 60, 622);
      ctx.stroke();
    }
  }

  // White French Shirt Cuffs + Gold Cufflinks + Poised Hands along bottom edge
  ctx.fillStyle = '#f8f3e8';
  for (const s of [-1, 1] as const) {
    ctx.save();
    ctx.translate(cx + s * 124, 558);
    ctx.rotate(s * 0.24);
    ctx.beginPath();
    ctx.roundRect(-24, -14, 48, 26, 5);
    ctx.fill();
    strokeInk(ctx, 3);
    ctx.fillStyle = '#f2ce72';
    ctx.beginPath();
    ctx.arc(s * 14, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawPoisedHands(ctx, cx, 568, 92, p.skin, false, isCaoTien);

  // 6. Sculpted Ears + Chiseled Masculine Head
  const headSkin = makeSkinGradient(ctx, cx, 110, 296, p.skin, '#b37d59');
  for (const s of [-1, 1] as const) {
    ctx.fillStyle = headSkin;
    ctx.beginPath();
    ctx.ellipse(cx + s * 74, 206, 16, 24, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.6);
  }

  // Head silhouette (strong masculine cheekbones & chiseled jawline)
  ctx.fillStyle = headSkin;
  ctx.beginPath();
  ctx.moveTo(cx, 98);
  ctx.bezierCurveTo(cx + 66, 98, cx + 78, 150, cx + 74, 206);
  ctx.bezierCurveTo(cx + 71, 244, cx + 56, 268, cx + 26, 286);
  ctx.quadraticCurveTo(cx, 298, cx - 26, 286);
  ctx.bezierCurveTo(cx - 56, 268, cx - 71, 244, cx - 74, 206);
  ctx.bezierCurveTo(cx - 78, 150, cx - 66, 98, cx, 98);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.4);

  // Subtle side-plane jawline shading
  ctx.fillStyle = 'rgba(104, 52, 30, 0.14)';
  ctx.beginPath();
  ctx.moveTo(cx + 50, 175);
  ctx.quadraticCurveTo(cx + 72, 224, cx + 48, 268);
  ctx.quadraticCurveTo(cx + 22, 286, cx, 292);
  ctx.quadraticCurveTo(cx + 32, 270, cx + 46, 232);
  ctx.closePath();
  ctx.fill();

  // 7. Eyes, Brows, Nose & Mouth
  drawEyesAndBrows(ctx, cx, 198, 30, false, expr, p.hair);
  drawNoseAndMouth(ctx, cx, 224, 256, false, p.lip, expr);

  // Đinh Lực's classic 1930s pencil mustache
  if (isBoss) {
    ctx.fillStyle = '#181210';
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 2, 242);
      ctx.quadraticCurveTo(cx + s * 16, 238, cx + s * 29, 247);
      ctx.quadraticCurveTo(cx + s * 16, 246, cx + s * 2, 246);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 8. Hair & Signature Headwear
  if (isBoss) {
    // Neat trimmed side hair under Fedora
    ctx.fillStyle = p.hair;
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(cx + s * 68, 148);
      ctx.quadraticCurveTo(cx + s * 80, 172, cx + s * 74, 202);
      ctx.lineTo(cx + s * 64, 186);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle noir cast shadow from Fedora brim across upper forehead
    ctx.fillStyle = 'rgba(20, 8, 6, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx, 162, 74, 18, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted 1930s Noir Felt Fedora
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.05);

    // Wide swooping snap-brim
    const brimGrad = ctx.createLinearGradient(-136, -6, 136, 28);
    brimGrad.addColorStop(0, '#3a3438');
    brimGrad.addColorStop(0.5, '#221e21');
    brimGrad.addColorStop(1, '#120f11');
    ctx.fillStyle = brimGrad;
    ctx.beginPath();
    ctx.moveTo(-132, 18);
    ctx.quadraticCurveTo(-56, -8, 0, 12);
    ctx.quadraticCurveTo(68, 28, 132, 8);
    ctx.quadraticCurveTo(72, 38, 0, 26);
    ctx.quadraticCurveTo(-68, 16, -132, 18);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4.2);

    // Pinched teardrop Fedora crown
    const crownGrad = ctx.createLinearGradient(-72, -96, 72, 10);
    crownGrad.addColorStop(0, '#464044');
    crownGrad.addColorStop(0.45, '#252124');
    crownGrad.addColorStop(1, '#131012');
    ctx.fillStyle = crownGrad;
    ctx.beginPath();
    ctx.moveTo(-78, 6);
    ctx.bezierCurveTo(-74, -46, -64, -84, -34, -88);
    ctx.quadraticCurveTo(0, -76, 34, -88); // center crease dent!
    ctx.bezierCurveTo(64, -84, 74, -46, 78, 6);
    ctx.quadraticCurveTo(0, 18, -78, 6);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4.4);

    // Grosgrain hatband + gold pin
    ctx.fillStyle = '#120e10';
    ctx.beginPath();
    ctx.moveTo(-77, -14);
    ctx.quadraticCurveTo(0, -4, 77, -14);
    ctx.lineTo(78, 6);
    ctx.quadraticCurveTo(0, 16, -78, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 206, 114, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-76, -12);
    ctx.quadraticCurveTo(0, -2, 76, -12);
    ctx.stroke();

    // Small gleaming gold hatpin
    ctx.fillStyle = '#f5d47a';
    ctx.beginPath();
    ctx.arc(54, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Sleek 1930s Shanghai slicked-back pompadour hair (Cao Tiến & Hứa Văn Cường)
    const hairGrad = ctx.createLinearGradient(cx - 75, 72, cx + 80, 195);
    hairGrad.addColorStop(0, '#2e2420');
    hairGrad.addColorStop(0.45, '#15100e');
    hairGrad.addColorStop(1, '#090606');
    ctx.fillStyle = hairGrad;

    ctx.beginPath();
    ctx.moveTo(cx - 75, 194);
    ctx.bezierCurveTo(cx - 88, 134, cx - 76, 86, cx - 22, 76);
    ctx.bezierCurveTo(cx + 28, 68, cx + 84, 92, cx + 82, 152);
    ctx.quadraticCurveTo(cx + 80, 180, cx + 74, 194);
    ctx.lineTo(cx + 66, 174);
    // Clean sculpted side-part hairline
    ctx.quadraticCurveTo(cx + 58, 138, cx + 22, 132);
    ctx.quadraticCurveTo(cx - 18, 128, cx - 42, 146);
    ctx.quadraticCurveTo(cx - 64, 144, cx - 68, 182);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4.2);

    // Glossy 1930s pomade hair shine ribbons
    ctx.strokeStyle = 'rgba(255, 232, 194, 0.34)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 32, 96);
    ctx.quadraticCurveTo(cx + 6, 86, cx + 44, 104);
    ctx.moveTo(cx - 12, 112);
    ctx.quadraticCurveTo(cx + 18, 106, cx + 52, 122);
    ctx.stroke();
  }

  // Hứa Văn Cường's signature Round Gold-Rimmed Spectacles
  if (hasScarf) {
    ctx.save();
    for (const s of [-1, 1] as const) {
      const gx = cx + s * 31;
      const gy = 200;
      // Subtle warm glass tint + diagonal reflection
      ctx.fillStyle = 'rgba(255, 245, 214, 0.14)';
      ctx.beginPath();
      ctx.arc(gx, gy, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 250, 232, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx - 12, gy - 10);
      ctx.lineTo(gx - 2, gy - 16);
      ctx.stroke();

      // Gold rim
      ctx.strokeStyle = '#f0cc72';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(gx, gy, 24, 0, Math.PI * 2);
      ctx.stroke();

      // Temple arm
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx + s * 24, gy - 2);
      ctx.lineTo(cx + s * 74, gy - 4);
      ctx.stroke();
    }
    // Arched bridge
    ctx.strokeStyle = '#f0cc72';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(cx - 7, 198);
    ctx.quadraticCurveTo(cx, 191, cx + 7, 198);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// ── Phùng Trình Trình (1930s Shanghai Socialite in Crimson Gold-Brocade Qipao) ─

function drawPhungTrinhTrinh(
  ctx: CanvasRenderingContext2D,
  p: CharacterPalette,
  expr: FaceExpression,
): void {
  const cx = 256;

  ctx.save();

  // 1. Back layer of 1930s Shanghai finger-wave bob (behind neck/ears)
  ctx.fillStyle = '#120b0a';
  ctx.beginPath();
  ctx.ellipse(cx, 206, 98, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 4.5);

  // 2. Graceful Slender Bare Arms & Shoulders
  const armSkin = makeSkinGradient(ctx, cx, 320, 560, p.skin, '#bc8663');
  ctx.fillStyle = armSkin;
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 98, 344);
    ctx.quadraticCurveTo(cx + s * 154, 412, cx + s * 146, 526);
    ctx.quadraticCurveTo(cx + s * 138, 568, cx + s * 96, 578);
    ctx.lineTo(cx + s * 74, 548);
    ctx.quadraticCurveTo(cx + s * 108, 522, cx + s * 106, 456);
    ctx.quadraticCurveTo(cx + s * 102, 400, cx + s * 78, 368);
    ctx.closePath();
    ctx.fill();
    strokeInk(ctx, 4);
  }

  // Delicate gold/jade bangle on right wrist
  ctx.strokeStyle = '#f4d37c';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(cx + 96, 536);
  ctx.lineTo(cx + 132, 550);
  ctx.stroke();
  strokeInk(ctx, 2);

  // 3. Fitted Crimson Silk Qipao Bodice, Cap Sleeves & Seated Lower Skirt/Lap
  const qipaoGrad = ctx.createLinearGradient(cx - 120, 300, cx + 130, 765);
  qipaoGrad.addColorStop(0, '#a31b29');
  qipaoGrad.addColorStop(0.45, p.suit);
  qipaoGrad.addColorStop(1, '#2b0409');
  ctx.fillStyle = qipaoGrad;

  ctx.beginPath();
  ctx.moveTo(cx - 42, 304);
  ctx.quadraticCurveTo(cx - 102, 316, cx - 132, 364); // left cap sleeve
  ctx.quadraticCurveTo(cx - 144, 392, cx - 122, 416);
  ctx.lineTo(cx - 94, 404);
  ctx.quadraticCurveTo(cx - 106, 466, cx - 84, 524); // hourglass waist
  ctx.quadraticCurveTo(cx - 126, 610, cx - 138, 766); // graceful seated qipao skirt/lap
  ctx.quadraticCurveTo(cx, 778, cx + 138, 766);
  ctx.quadraticCurveTo(cx + 126, 610, cx + 84, 524);
  ctx.quadraticCurveTo(cx + 106, 466, cx + 94, 404);
  ctx.lineTo(cx + 122, 416);
  ctx.quadraticCurveTo(cx + 144, 392, cx + 132, 364); // right cap sleeve
  ctx.quadraticCurveTo(cx + 102, 316, cx + 42, 304);
  ctx.closePath();
  ctx.fill();

  // Clip gold floral brocade embroidery inside Qipao
  ctx.save();
  ctx.clip();
  // Silk specular highlight over bust
  const silkGlow = ctx.createRadialGradient(cx - 18, 390, 12, cx, 420, 140);
  silkGlow.addColorStop(0, 'rgba(255, 212, 178, 0.24)');
  silkGlow.addColorStop(1, 'rgba(255, 212, 178, 0)');
  ctx.fillStyle = silkGlow;
  ctx.fillRect(cx - 150, 300, 300, 300);

  // Subtle seated lap shadow depth
  const lapShade = ctx.createLinearGradient(cx, 575, cx, 775);
  lapShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  lapShade.addColorStop(1, 'rgba(0, 0, 0, 0.50)');
  ctx.fillStyle = lapShade;
  ctx.fillRect(cx - 150, 575, 300, 205);

  // Delicate gold Art Deco peonies/chrysanthemums
  const drawGoldBlossom = (bx: number, by: number, r: number) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.strokeStyle = 'rgba(244, 208, 114, 0.62)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, a, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f5d47a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawGoldBlossom(cx - 46, 424, 22);
  drawGoldBlossom(cx + 38, 488, 25);
  drawGoldBlossom(cx - 28, 540, 18);
  drawGoldBlossom(cx + 58, 376, 15);
  drawGoldBlossom(cx + 42, 648, 24);
  drawGoldBlossom(cx - 56, 686, 20);
  ctx.restore();
  strokeInk(ctx, 4.4);

  // High Mandarin Collar + Gold Piping + Diagonal Pankou Frog Buttons
  ctx.fillStyle = p.suit;
  ctx.beginPath();
  ctx.roundRect(cx - 34, 276, 68, 42, 8);
  ctx.fill();
  strokeInk(ctx, 3.6);

  // Gold piping along collar & diagonal closure curve
  ctx.strokeStyle = '#f2ce72';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 32, 280);
  ctx.lineTo(cx + 32, 280);
  ctx.moveTo(cx, 280);
  ctx.lineTo(cx, 316);
  ctx.quadraticCurveTo(cx + 56, 336, cx + 92, 394);
  ctx.stroke();

  // 3 golden frog-button clasps
  ctx.fillStyle = '#fae096';
  for (const [fx, fy] of [
    [cx, 314],
    [cx + 36, 336],
    [cx + 68, 364],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(fx, fy, 7, 4.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 1.8);
  }

  // Graceful Poised Hands along bottom edge
  drawPoisedHands(ctx, cx, 566, 78, p.skin, true, false);

  // 4. Slender Neck, Ears & Delicate Oval Face
  const faceSkin = makeSkinGradient(ctx, cx, 108, 282, p.skin, '#bf8968');
  ctx.fillStyle = faceSkin;
  ctx.fillRect(cx - 24, 240, 48, 44);
  // Subtle chin shadow
  ctx.fillStyle = 'rgba(98, 42, 24, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, 266, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const s of [-1, 1] as const) {
    ctx.fillStyle = faceSkin;
    ctx.beginPath();
    ctx.ellipse(cx + s * 66, 200, 13, 20, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3.2);

    // Teardrop Pearl & Gold Earrings
    ctx.fillStyle = '#f5d47a';
    ctx.beginPath();
    ctx.arc(cx + s * 68, 218, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fcf8ee';
    ctx.beginPath();
    ctx.ellipse(cx + s * 68, 234, 7.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.2);
  }

  // Soft feminine oval jawline
  ctx.fillStyle = faceSkin;
  ctx.beginPath();
  ctx.moveTo(cx, 98);
  ctx.bezierCurveTo(cx + 60, 98, cx + 68, 152, cx + 65, 198);
  ctx.bezierCurveTo(cx + 61, 236, cx + 42, 266, cx, 280);
  ctx.bezierCurveTo(cx - 42, 266, cx - 61, 236, cx - 65, 198);
  ctx.bezierCurveTo(cx - 68, 152, cx - 60, 98, cx, 98);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.2);

  // 5. Eyes, Arched Brows, Delicate Nose & Crimson Lips
  drawEyesAndBrows(ctx, cx, 194, 28, true, expr, p.hair);
  drawNoseAndMouth(ctx, cx, 218, 248, true, p.lip, expr);

  // 6. Iconic 1930s Shanghai Glossy Finger-Wave Bob Hair
  const hairGrad = ctx.createLinearGradient(cx - 90, 74, cx + 90, 265);
  hairGrad.addColorStop(0, '#332420');
  hairGrad.addColorStop(0.5, '#17100e');
  hairGrad.addColorStop(1, '#090606');
  ctx.fillStyle = hairGrad;

  // Sweeping crown & side finger-waves framing her face
  ctx.beginPath();
  ctx.moveTo(cx - 66, 200);
  ctx.bezierCurveTo(cx - 96, 178, cx - 96, 108, cx - 34, 82);
  ctx.bezierCurveTo(cx + 22, 64, cx + 88, 92, cx + 92, 162);
  ctx.bezierCurveTo(cx + 96, 202, cx + 86, 240, cx + 64, 256);
  ctx.quadraticCurveTo(cx + 76, 224, cx + 66, 190);
  // Deep side-part forehead S-wave sweep
  ctx.quadraticCurveTo(cx + 58, 146, cx + 18, 134);
  ctx.quadraticCurveTo(cx - 18, 122, cx - 44, 152);
  ctx.quadraticCurveTo(cx - 64, 172, cx - 66, 200);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.2);

  // Left curled bob wave tucking softly near her cheek
  ctx.beginPath();
  ctx.moveTo(cx - 64, 186);
  ctx.bezierCurveTo(cx - 96, 198, cx - 98, 242, cx - 64, 258);
  ctx.quadraticCurveTo(cx - 72, 226, cx - 62, 202);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.8);

  // Glossy finger-wave highlight ribbons
  ctx.strokeStyle = 'rgba(255, 228, 190, 0.36)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 26, 98);
  ctx.quadraticCurveTo(cx + 12, 88, cx + 52, 114);
  ctx.moveTo(cx + 68, 142);
  ctx.quadraticCurveTo(cx + 82, 168, cx + 74, 194);
  ctx.moveTo(cx - 76, 154);
  ctx.quadraticCurveTo(cx - 86, 182, cx - 76, 210);
  ctx.stroke();

  ctx.restore();
}
