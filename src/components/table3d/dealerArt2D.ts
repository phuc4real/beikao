import * as THREE from 'three';

export type DealerPose = 'idle' | 'betting' | 'dealing' | 'celebrate' | 'shocked';

const dealerSpriteCache = new Map<DealerPose, THREE.CanvasTexture | null>();

const INK = '#160b09';

function strokeInk(ctx: CanvasRenderingContext2D, width = 4.2): void {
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
): CanvasGradient {
  const grad = ctx.createLinearGradient(cx - 52, topY, cx + 62, botY);
  grad.addColorStop(0, '#fae0c7');
  grad.addColorStop(0.42, '#ecc19f');
  grad.addColorStop(1, '#bd8665');
  return grad;
}

/**
 * Render a crisp, high-DPI (512×840) transparent 2D illustrated 1930s Shanghai
 * Female Casino Croupier ("Nữ Dealer") cutout matching the painterly HD-2D
 * salon character art style:
 * - Sculpted 1930s finger-wave updo with a golden Art Deco sunburst hairpin
 * - Tailored emerald-jade & black velvet casino waistcoat, ivory silk blouse,
 *   crimson silk bow tie, gold buttons & dealer brooch
 * - White satin croupier gloves with pose-specific card dealing / welcoming gestures
 * - Grounded lower pencil-skirt silhouette extending below the mahogany rail
 */
export function getDealer2DSpriteTexture(pose: DealerPose = 'idle'): THREE.CanvasTexture | null {
  if (dealerSpriteCache.has(pose)) return dealerSpriteCache.get(pose)!;

  if (typeof document === 'undefined') {
    dealerSpriteCache.set(pose, null);
    return null;
  }

  const W = 512;
  const H = 840;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) {
    dealerSpriteCache.set(pose, null);
    return null;
  }

  ctx.clearRect(0, 0, W, H);

  const fg = document.createElement('canvas');
  fg.width = W;
  fg.height = H;
  const g = fg.getContext('2d')!;

  drawFemaleDealer(g, pose);

  // Soft warm golden chandelier rim-glow around her human silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(255, 224, 150, 0.42)';
  ctx.shadowBlur = 15;
  ctx.shadowOffsetY = -2;
  ctx.drawImage(fg, 0, 0);
  ctx.restore();

  ctx.drawImage(fg, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  dealerSpriteCache.set(pose, tex);
  return tex;
}

function drawMiniCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  w = 42,
  h = 60,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  // Ornate crimson-gold card back
  const grad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, '#8f1722');
  grad.addColorStop(0.55, '#590b13');
  grad.addColorStop(1, '#36060b');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 5);
  ctx.fill();

  // Ivory edge & ink outline
  ctx.strokeStyle = '#f5e7c4';
  ctx.lineWidth = 3.2;
  ctx.stroke();
  strokeInk(ctx, 2.6);

  // Inner gold filigree frame + central sunburst emblem
  ctx.strokeStyle = '#f2cc70';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10);

  ctx.fillStyle = '#f5d47b';
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(w, h) * 0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGlovedHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  flipX = 1,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(flipX * scale, scale);

  // Crisp white satin dealer glove
  const gGrad = ctx.createLinearGradient(-22, -20, 26, 24);
  gGrad.addColorStop(0, '#fffdf7');
  gGrad.addColorStop(0.65, '#efe7d6');
  gGrad.addColorStop(1, '#c8bba4');
  ctx.fillStyle = gGrad;

  ctx.beginPath();
  ctx.moveTo(-24, 12);
  ctx.quadraticCurveTo(-22, -12, -2, -16);
  ctx.quadraticCurveTo(18, -18, 28, -4);
  ctx.quadraticCurveTo(32, 10, 16, 18);
  ctx.quadraticCurveTo(-4, 22, -24, 12);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.4);

  // Delicate glove stitching lines
  ctx.strokeStyle = 'rgba(130, 114, 92, 0.52)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, -9);
  ctx.quadraticCurveTo(6, -3, 12, 8);
  ctx.moveTo(6, -11);
  ctx.quadraticCurveTo(16, -5, 20, 5);
  ctx.stroke();

  ctx.restore();
}

function drawDealerEyesAndBrows(
  ctx: CanvasRenderingContext2D,
  cx: number,
  eyeY: number,
  sep: number,
  pose: DealerPose,
): void {
  const eyeW = 19;
  const eyeH =
    pose === 'shocked'
      ? 14
      : pose === 'dealing'
        ? 9
        : pose === 'celebrate'
          ? 10.5
          : 11.5;

  for (const s of [-1, 1] as const) {
    const ex = cx + s * sep;

    // Soft smoky warm-bronze eyeshadow
    ctx.fillStyle = 'rgba(116, 62, 46, 0.24)';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - 3, eyeW + 4, eyeH + 4, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Sclera
    ctx.fillStyle = '#fbf7ef';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark espresso iris & pupil (glancing slightly toward table during dealing)
    const lookY = pose === 'dealing' ? 2.5 : pose === 'betting' ? 1 : 0;
    const lookX = pose === 'dealing' ? 3 : 0;
    const irisR = pose === 'shocked' ? 7.2 : 9.2;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW - 1, eyeH - 0.5, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#291711';
    ctx.beginPath();
    ctx.arc(ex + lookX, eyeY + lookY, irisR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090505';
    ctx.beginPath();
    ctx.arc(ex + lookX, eyeY + lookY, irisR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    // Sparkling double catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + lookX - 3.2, eyeY + lookY - 3.2, 2.9, 0, Math.PI * 2);
    ctx.arc(ex + lookX + 3.2, eyeY + lookY + 2.4, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Winged 1930s upper eyeliner & lashes
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - s * (eyeW + 1), eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - eyeH - 2, ex + s * (eyeW + 6), eyeY - 3.5);
    ctx.stroke();

    // Delicate lower lid line
    ctx.strokeStyle = 'rgba(42, 20, 14, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - eyeW + 4, eyeY + eyeH - 1.5);
    ctx.quadraticCurveTo(ex, eyeY + eyeH + 1.5, ex + eyeW - 4, eyeY + eyeH - 1.5);
    ctx.stroke();

    // Expressive slender arched brows
    const browY = eyeY - eyeH - (pose === 'shocked' ? 14 : pose === 'betting' || pose === 'celebrate' ? 11 : 9);
    const tilt = pose === 'dealing' ? 2.5 : pose === 'shocked' ? -4 : -1.5;
    ctx.strokeStyle = '#1b110e';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(ex - s * (eyeW + 2), browY + tilt);
    ctx.quadraticCurveTo(ex + s * 4, browY - 5, ex + s * (eyeW + 4), browY + 2);
    ctx.stroke();
  }
}

function drawDealerNoseAndMouth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  noseY: number,
  mouthY: number,
  pose: DealerPose,
): void {
  // Delicate nose bridge & tip
  ctx.strokeStyle = 'rgba(116, 58, 38, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 2, noseY - 15);
  ctx.quadraticCurveTo(cx + 5, noseY + 3, cx + 1, noseY + 8);
  ctx.quadraticCurveTo(cx - 3, noseY + 11, cx - 6, noseY + 7);
  ctx.stroke();

  // Warm rose cheek blush
  ctx.fillStyle = 'rgba(214, 78, 86, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx - 35, noseY + 6, 17, 9.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 35, noseY + 6, 17, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const lipColor = '#b81d2c';
  if (pose === 'shocked') {
    ctx.fillStyle = '#4a1218';
    ctx.strokeStyle = lipColor;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 2, 9.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'celebrate' || pose === 'betting') {
    // Radiant welcoming smile
    ctx.fillStyle = '#faf4ea';
    ctx.strokeStyle = lipColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 21, mouthY - 1);
    ctx.quadraticCurveTo(cx, mouthY + 3, cx + 21, mouthY - 1);
    ctx.quadraticCurveTo(cx, mouthY + (pose === 'celebrate' ? 17 : 13), cx - 21, mouthY - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Poised 1930s crimson-rose smile with Cupid's bow
    const smileCurve = pose === 'dealing' ? 3 : 6.5;
    ctx.fillStyle = lipColor;
    ctx.beginPath();
    ctx.moveTo(cx - 19, mouthY + 1);
    ctx.quadraticCurveTo(cx - 7, mouthY - 6, cx, mouthY - 2);
    ctx.quadraticCurveTo(cx + 7, mouthY - 6, cx + 19, mouthY + 1);
    ctx.quadraticCurveTo(cx, mouthY + 8.5 + smileCurve * 0.4, cx - 19, mouthY + 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(84, 12, 18, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 17, mouthY + 1);
    ctx.quadraticCurveTo(cx, mouthY + 2 + smileCurve * 0.3, cx + 17, mouthY + 1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 224, 215, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 4.2, 6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFemaleDealer(ctx: CanvasRenderingContext2D, pose: DealerPose): void {
  const cx = 256;

  ctx.save();

  // ── 1. Sculpted 1930s Chignon / Updo Hair Bun (behind crown) + Gold Sunburst Comb ──
  ctx.fillStyle = '#150d0b';
  ctx.beginPath();
  ctx.ellipse(cx + 38, 122, 48, 44, 0.25, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 4.2);

  // Golden Art Deco sunburst hairpin peeking behind her updo
  ctx.save();
  ctx.translate(cx + 56, 98);
  ctx.rotate(0.42);
  ctx.strokeStyle = '#f5d47b';
  ctx.lineWidth = 3.2;
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.26 - Math.PI * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.stroke();
  }
  ctx.fillStyle = '#fae19a';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 2.2);
  ctx.restore();

  // Lower hair nape volume behind neck
  ctx.fillStyle = '#120b09';
  ctx.beginPath();
  ctx.ellipse(cx, 204, 84, 72, 0, 0, Math.PI * 2);
  ctx.fill();
  strokeInk(ctx, 4);

  // ── 2. Standing Tailored Dark-Obsidian Skirt (extends deep below rail so zero float!) ──
  const skirtGrad = ctx.createLinearGradient(cx - 120, 540, cx + 120, 830);
  skirtGrad.addColorStop(0, '#18181f');
  skirtGrad.addColorStop(0.55, '#101016');
  skirtGrad.addColorStop(1, '#07070b');
  ctx.fillStyle = skirtGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 82, 544);
  ctx.quadraticCurveTo(cx - 118, 634, cx - 122, 826);
  ctx.quadraticCurveTo(cx, 836, cx + 122, 826);
  ctx.quadraticCurveTo(cx + 118, 634, cx + 82, 544);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4.4);

  // Subtle gold Art Deco waist belt buckle
  ctx.fillStyle = '#1b1b22';
  ctx.fillRect(cx - 84, 536, 168, 22);
  ctx.strokeStyle = '#e8c160';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 84, 536, 168, 22);
  ctx.fillStyle = '#f5d47a';
  ctx.beginPath();
  ctx.roundRect(cx - 16, 538, 32, 18, 4);
  ctx.fill();
  strokeInk(ctx, 2);

  // ── 3. Crisp Ivory Satin Blouse Sleeves (Upper arms) ──
  const blouseGrad = ctx.createLinearGradient(cx - 160, 310, cx + 160, 560);
  blouseGrad.addColorStop(0, '#fcf8ee');
  blouseGrad.addColorStop(0.55, '#ede3ce');
  blouseGrad.addColorStop(1, '#c8bba2');

  // Left sleeve (holds deck / mini-fan)
  ctx.fillStyle = blouseGrad;
  ctx.beginPath();
  if (pose === 'shocked') {
    ctx.moveTo(cx - 84, 330);
    ctx.quadraticCurveTo(cx - 154, 380, cx - 156, 444);
    ctx.quadraticCurveTo(cx - 154, 488, cx - 124, 476);
    ctx.quadraticCurveTo(cx - 104, 446, cx - 96, 396);
  } else if (pose === 'celebrate') {
    ctx.moveTo(cx - 84, 330);
    ctx.quadraticCurveTo(cx - 152, 390, cx - 148, 466);
    ctx.quadraticCurveTo(cx - 134, 494, cx - 104, 472);
    ctx.quadraticCurveTo(cx - 98, 424, cx - 86, 386);
  } else {
    ctx.moveTo(cx - 84, 330);
    ctx.quadraticCurveTo(cx - 148, 400, cx - 144, 514);
    ctx.quadraticCurveTo(cx - 134, 558, cx - 94, 562);
    ctx.lineTo(cx - 76, 526);
    ctx.quadraticCurveTo(cx - 102, 492, cx - 100, 426);
    ctx.quadraticCurveTo(cx - 96, 378, cx - 78, 362);
  }
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // Right sleeve (dynamic by pose: welcoming sweep / brisk card-dealing reach / poise)
  ctx.fillStyle = blouseGrad;
  ctx.beginPath();
  if (pose === 'dealing') {
    // Arm sweeping briskly out & forward to flick a card across the felt!
    ctx.moveTo(cx + 84, 330);
    ctx.quadraticCurveTo(cx + 158, 388, cx + 194, 468);
    ctx.quadraticCurveTo(cx + 206, 502, cx + 174, 516);
    ctx.quadraticCurveTo(cx + 142, 506, cx + 114, 448);
    ctx.quadraticCurveTo(cx + 96, 404, cx + 78, 366);
  } else if (pose === 'betting') {
    // Graceful welcoming gesture toward the table
    ctx.moveTo(cx + 84, 330);
    ctx.quadraticCurveTo(cx + 158, 398, cx + 184, 492);
    ctx.quadraticCurveTo(cx + 182, 526, cx + 152, 526);
    ctx.quadraticCurveTo(cx + 124, 496, cx + 104, 434);
    ctx.quadraticCurveTo(cx + 94, 392, cx + 78, 366);
  } else if (pose === 'shocked' || pose === 'celebrate') {
    ctx.moveTo(cx + 84, 330);
    ctx.quadraticCurveTo(cx + 154, 386, cx + 152, 456);
    ctx.quadraticCurveTo(cx + 142, 490, cx + 112, 474);
    ctx.quadraticCurveTo(cx + 102, 430, cx + 86, 386);
  } else {
    ctx.moveTo(cx + 84, 330);
    ctx.quadraticCurveTo(cx + 148, 400, cx + 142, 516);
    ctx.quadraticCurveTo(cx + 132, 560, cx + 92, 564);
    ctx.lineTo(cx + 76, 526);
    ctx.quadraticCurveTo(cx + 102, 492, cx + 100, 426);
    ctx.quadraticCurveTo(cx + 96, 378, cx + 78, 362);
  }
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // ── 4. Ivory Silk Blouse Chest + Tailored Emerald-Jade & Black Velvet Croupier Waistcoat ──
  // Blouse base under waistcoat
  ctx.fillStyle = blouseGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 46, 304);
  ctx.lineTo(cx + 46, 304);
  ctx.lineTo(cx + 88, 344);
  ctx.lineTo(cx + 76, 540);
  ctx.lineTo(cx - 76, 540);
  ctx.lineTo(cx - 88, 344);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 3.8);

  // Deep Emerald-Jade Velvet Waistcoat (fitted hourglass silhouette with angled points)
  const vestGrad = ctx.createLinearGradient(cx - 100, 314, cx + 100, 562);
  vestGrad.addColorStop(0, '#145842');
  vestGrad.addColorStop(0.45, '#0b3c2d');
  vestGrad.addColorStop(1, '#062018');
  ctx.fillStyle = vestGrad;

  ctx.beginPath();
  ctx.moveTo(cx - 50, 312);
  ctx.quadraticCurveTo(cx - 96, 326, cx - 102, 362);
  ctx.quadraticCurveTo(cx - 86, 412, cx - 92, 456);
  ctx.quadraticCurveTo(cx - 88, 506, cx - 82, 544);
  ctx.lineTo(cx - 34, 566); // left waistcoat hem point
  ctx.lineTo(cx, 544); // center v-notch
  ctx.lineTo(cx + 34, 566); // right waistcoat hem point
  ctx.lineTo(cx + 82, 544);
  ctx.quadraticCurveTo(cx + 88, 506, cx + 92, 456);
  ctx.quadraticCurveTo(cx + 86, 412, cx + 102, 362);
  ctx.quadraticCurveTo(cx + 96, 326, cx + 50, 312);
  // Crisp V-neckline revealing ivory blouse & crimson bow tie
  ctx.lineTo(cx + 36, 316);
  ctx.lineTo(cx, 414);
  ctx.lineTo(cx - 36, 316);
  ctx.closePath();
  ctx.fill();

  // Velvet specular sheen & gold Art Deco piping along waistcoat lapels
  ctx.save();
  ctx.clip();
  const vestSheen = ctx.createRadialGradient(cx - 26, 396, 10, cx, 420, 128);
  vestSheen.addColorStop(0, 'rgba(130, 232, 188, 0.22)');
  vestSheen.addColorStop(1, 'rgba(130, 232, 188, 0)');
  ctx.fillStyle = vestSheen;
  ctx.fillRect(cx - 115, 310, 230, 260);
  ctx.restore();
  strokeInk(ctx, 4.2);

  // Gold braided lapel trim & center placket
  ctx.strokeStyle = '#f2ce72';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 38, 318);
  ctx.lineTo(cx, 416);
  ctx.lineTo(cx + 38, 318);
  ctx.moveTo(cx, 416);
  ctx.lineTo(cx, 542);
  ctx.stroke();

  // 4 gleaming gold waistcoat buttons
  ctx.fillStyle = '#fae19a';
  for (const by of [438, 468, 498, 526]) {
    ctx.beginPath();
    ctx.arc(cx, by, 5.2, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 1.8);
  }

  // Golden Dealer Diamond-Star Brooch pinned on left chest
  ctx.save();
  ctx.translate(cx + 46, 394);
  ctx.fillStyle = '#f5d47b';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(10, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.2);
  ctx.fillStyle = '#c41e2e';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Crisp White Collar Tips + Crimson Silk Bow Tie
  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.moveTo(cx - 34, 296);
  ctx.lineTo(cx - 4, 326);
  ctx.lineTo(cx - 38, 336);
  ctx.closePath();
  ctx.moveTo(cx + 34, 296);
  ctx.lineTo(cx + 4, 326);
  ctx.lineTo(cx + 38, 336);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.8);

  // Crimson velvet bow tie
  ctx.fillStyle = '#a81424';
  ctx.beginPath();
  ctx.moveTo(cx, 324);
  ctx.lineTo(cx - 28, 310);
  ctx.quadraticCurveTo(cx - 34, 324, cx - 28, 338);
  ctx.lineTo(cx, 328);
  ctx.lineTo(cx + 28, 338);
  ctx.quadraticCurveTo(cx + 34, 324, cx + 28, 310);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 2.8);
  ctx.fillStyle = '#f2cc70';
  ctx.beginPath();
  ctx.roundRect(cx - 6, 319, 12, 12, 3);
  ctx.fill();
  strokeInk(ctx, 2);

  // ── 5. Neck, Ears, Jade-Gold Earrings & Graceful Oval Face ──
  const skinGrad = makeSkinGradient(ctx, cx, 108, 286);
  ctx.fillStyle = skinGrad;
  ctx.fillRect(cx - 22, 240, 44, 58);

  // Soft chin shadow on neck
  ctx.fillStyle = 'rgba(104, 44, 26, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, 266, 24, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const s of [-1, 1] as const) {
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.ellipse(cx + s * 64, 200, 12.5, 19.5, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 3);

    // Emerald-Jade & Gold Teardrop Earrings
    ctx.fillStyle = '#f5d47a';
    ctx.beginPath();
    ctx.arc(cx + s * 66, 218, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b8a64';
    ctx.beginPath();
    ctx.ellipse(cx + s * 66, 234, 7.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    strokeInk(ctx, 2.2);
    // Tiny specular gleam on jade drop
    ctx.fillStyle = 'rgba(220, 255, 240, 0.6)';
    ctx.beginPath();
    ctx.arc(cx + s * 64, 230, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Feminine sculpted oval jawline
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.moveTo(cx, 100);
  ctx.bezierCurveTo(cx + 58, 100, cx + 66, 152, cx + 63, 196);
  ctx.bezierCurveTo(cx + 59, 234, cx + 40, 264, cx, 278);
  ctx.bezierCurveTo(cx - 40, 264, cx - 59, 234, cx - 63, 196);
  ctx.bezierCurveTo(cx - 66, 152, cx - 58, 100, cx, 100);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // Eyes, Brows, Nose & Lips
  drawDealerEyesAndBrows(ctx, cx, 194, 27, pose);
  drawDealerNoseAndMouth(ctx, cx, 218, 246, pose);

  // ── 6. Glossy 1930s Side-Part Swept Finger-Wave Hair Framing Face ──
  const hairGrad = ctx.createLinearGradient(cx - 88, 76, cx + 88, 256);
  hairGrad.addColorStop(0, '#36241e');
  hairGrad.addColorStop(0.48, '#1a110e');
  hairGrad.addColorStop(1, '#090606');
  ctx.fillStyle = hairGrad;

  ctx.beginPath();
  ctx.moveTo(cx - 64, 198);
  ctx.bezierCurveTo(cx - 92, 174, cx - 90, 104, cx - 28, 82);
  ctx.bezierCurveTo(cx + 26, 66, cx + 86, 94, cx + 88, 160);
  ctx.quadraticCurveTo(cx + 88, 194, cx + 66, 218);
  ctx.quadraticCurveTo(cx + 72, 186, cx + 62, 162);
  // Glamorous side-part S-wave over forehead
  ctx.quadraticCurveTo(cx + 46, 134, cx + 8, 132);
  ctx.quadraticCurveTo(cx - 26, 128, cx - 48, 156);
  ctx.quadraticCurveTo(cx - 62, 174, cx - 64, 198);
  ctx.closePath();
  ctx.fill();
  strokeInk(ctx, 4);

  // Glossy hair shine ribbons
  ctx.strokeStyle = 'rgba(255, 228, 190, 0.36)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 24, 98);
  ctx.quadraticCurveTo(cx + 14, 88, cx + 52, 114);
  ctx.moveTo(cx - 72, 146);
  ctx.quadraticCurveTo(cx - 78, 168, cx - 70, 186);
  ctx.stroke();

  // ── 7. Gloved Croupier Hands & Playing Cards (Pose-specific!) ──
  if (pose === 'dealing') {
    // Left gloved hand cradling the stacked dealing deck
    drawMiniCard(ctx, cx - 104, 526, -0.18, 44, 62);
    drawMiniCard(ctx, cx - 98, 520, -0.14, 44, 62);
    drawGlovedHand(ctx, cx - 96, 548, 0.12, -1, 0.9);

    // Subtle golden motion arc behind the flicked card!
    ctx.strokeStyle = 'rgba(255, 224, 132, 0.65)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 136, 480);
    ctx.quadraticCurveTo(cx + 186, 466, cx + 224, 492);
    ctx.stroke();

    // Right gloved hand extended flicking a fresh playing card across the felt
    drawMiniCard(ctx, cx + 214, 502, 0.48, 44, 62);
    drawGlovedHand(ctx, cx + 184, 504, 0.36, 1, 0.94);
  } else if (pose === 'betting') {
    // Left gloved hand holding neat card fan
    drawMiniCard(ctx, cx - 110, 524, -0.34, 40, 56);
    drawMiniCard(ctx, cx - 98, 518, -0.14, 40, 56);
    drawGlovedHand(ctx, cx - 94, 548, 0.14, -1, 0.9);

    // Right gloved hand open gracefully welcoming bets
    drawGlovedHand(ctx, cx + 168, 514, -0.22, 1, 0.94);
  } else if (pose === 'celebrate') {
    // Joyful sparkling celebration gesture
    ctx.fillStyle = '#ffe594';
    for (const [sx, sy, sr] of [
      [cx - 154, 412, 7],
      [cx + 158, 418, 8],
      [cx + 132, 376, 5],
      [cx - 126, 372, 5.5],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.35, sy - sr * 0.35);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.35, sy + sr * 0.35);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.35, sy - sr * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    drawGlovedHand(ctx, cx - 126, 464, -0.45, -1, 0.9);
    drawGlovedHand(ctx, cx + 128, 464, 0.45, 1, 0.9);
  } else if (pose === 'shocked') {
    // Startled gloved hands raised near shoulders
    drawGlovedHand(ctx, cx - 134, 458, -0.6, -1, 0.9);
    drawGlovedHand(ctx, cx + 134, 458, 0.6, 1, 0.9);
  } else {
    // Idle: gracefully holding a neat 3-card fan in left gloved hand, right hand poised
    drawMiniCard(ctx, cx - 116, 524, -0.42, 40, 56);
    drawMiniCard(ctx, cx - 102, 516, -0.18, 40, 56);
    drawMiniCard(ctx, cx - 88, 520, 0.08, 40, 56);
    drawGlovedHand(ctx, cx - 96, 548, 0.14, -1, 0.9);
    drawGlovedHand(ctx, cx + 96, 550, -0.14, 1, 0.9);
  }

  ctx.restore();
}
