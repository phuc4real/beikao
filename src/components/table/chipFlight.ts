/**
 * Cosmetic plaque/chip flight: when a bet is placed, a staggered burst of
 * stylized casino plaques arcs from the betting bar onto my seat's plaque
 * stack on the felt, spawning a crisp landing ripple. Purely presentational —
 * imperative DOM + Web Animations API, never part of state or the protocol.
 */

import { ANIM } from '@/config/animation';

const PLAQUE_W = 54;
const PLAQUE_H = 34;
const FLIGHT_MS = ANIM.chipFlightMs;
const STAGGER_MS = ANIM.chipStaggerMs;
const PLAQUE_COUNT = 4;

/** Fly rectangular casino plaques from `from` (the bet button) to my seat pot. */
export function flyChipsToPot(from: HTMLElement, chipStyle: string, label: string): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const myPot = document.querySelector('.my-pot');
  const felt = document.querySelector('.felt-inner');
  const stage3d = document.querySelector('.table-3d-host');
  const target = myPot ?? felt ?? stage3d;
  if (!target || typeof from.animate !== 'function') return;

  const f = from.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const sx = f.left + f.width / 2 - PLAQUE_W / 2;
  const sy = f.top + f.height / 2 - PLAQUE_H / 2;
  const tx = myPot ? t.left + t.width / 2 : felt ? t.left + t.width / 2 : t.left + t.width * 0.62;
  const ty = myPot ? t.top + t.height / 2 : felt ? t.top + t.height * 0.9 : t.top + t.height * 0.64;
  const dx = tx - PLAQUE_W / 2 - sx;
  const dy = ty - PLAQUE_H / 2 - sy;

  for (let i = 0; i < PLAQUE_COUNT; i++) {
    const plaque = document.createElement('div');
    plaque.className = `plaque-fly ${chipStyle}`;
    plaque.style.left = `${sx}px`;
    plaque.style.top = `${sy}px`;
    if (i === PLAQUE_COUNT - 1) {
      const face = document.createElement('span');
      face.className = 'plaque-fly-face';
      face.textContent = label;
      plaque.appendChild(face);
    }
    document.body.appendChild(plaque);

    const spread = (i - (PLAQUE_COUNT - 1) / 2) * 11;
    const peakY = Math.min(-75, dy * 0.52 - 78 - i * 8);
    const spin = spread * 2.4;
    const anim = plaque.animate(
      [
        {
          transform: 'translate(0, 0) scale(1.05) rotate(0deg)',
          opacity: 0.95,
        },
        {
          transform: `translate(${dx * 0.48 + spread}px, ${peakY}px) scale(0.92) rotate(${spin}deg)`,
          opacity: 1,
          offset: 0.5,
        },
        {
          transform: `translate(${dx + spread * 0.35}px, ${dy - i * 3}px) scale(0.68) rotate(${spread * 0.6}deg)`,
          opacity: 0.98,
          offset: 0.88,
        },
        {
          transform: `translate(${dx + spread * 0.35}px, ${dy - i * 3}px) scale(0.62)`,
          opacity: 0,
        },
      ],
      {
        duration: FLIGHT_MS,
        delay: i * STAGGER_MS,
        easing: 'cubic-bezier(0.22, 0.88, 0.28, 1)',
        fill: 'forwards',
      },
    );

    const cleanup = () => {
      plaque.remove();
      if (i === PLAQUE_COUNT - 1) spawnLandingRipple(tx, ty);
    };
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
  }
}

function spawnLandingRipple(cx: number, cy: number): void {
  const ring = document.createElement('div');
  ring.className = 'plaque-ripple';
  ring.style.left = `${cx}px`;
  ring.style.top = `${cy}px`;
  document.body.appendChild(ring);
  const anim = ring.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.35)', opacity: 0.85 },
      { transform: 'translate(-50%, -50%) scale(1.55)', opacity: 0 },
    ],
    { duration: 340, easing: 'ease-out', fill: 'forwards' },
  );
  const cleanup = () => ring.remove();
  anim.onfinish = cleanup;
  anim.oncancel = cleanup;
}
