/**
 * Zero-asset procedural Web Audio API synthesizer for Beikao.
 * - Multi-layered foley (paper slide + card snap, ceramic chip clinks, wooden slam)
 * - Pitch-escalation for card flips 1 → 2 → 3 (Balatro-inspired)
 * - Acoustic tension + sub-bass drop + 1930s brass chime on Cào 9 / Ba Tiên / jackpot
 * - Optional procedural 1930s Shanghai salon jazz ambient loop (separate channel)
 *
 * Safe in headless / jsdom / pre-interaction browsers: never throws.
 */
import { usePrefs } from './prefs';

type AudioCtxCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let bgmGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockBound = false;
let bgmDucked = false;
let bgmTimer: ReturnType<typeof setInterval> | null = null;
let bgmStep = 0;
let bgmRoomSource: AudioBufferSourceNode | null = null;
let lastHoverAt = 0;

// 1930s Shanghai salon jazz progression: Cmaj7 – Am7 – Dm7 – G7
const BGM_CHORDS: ReadonlyArray<readonly number[]> = [
  [130.81, 164.81, 196.0, 246.94], // Cmaj7
  [110.0, 130.81, 164.81, 196.0], // Am7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [98.0, 123.47, 146.83, 174.61], // G7
];

function getAudioCtor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = getAudioCtor();
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.92;
    masterGain.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = getSfxLevel();
    sfxGain.connect(masterGain);

    bgmGain = ctx.createGain();
    bgmGain.gain.value = getBgmLevel();
    bgmGain.connect(masterGain);

    // Reusable 1-second white noise buffer for all paper/wood/room foley.
    const len = ctx.sampleRate;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return ctx;
  } catch {
    return null;
  }
}

function getSfxLevel(): number {
  const { sfxEnabled, sfxVolume } = usePrefs.getState();
  return sfxEnabled ? sfxVolume : 0;
}

function getBgmLevel(): number {
  const { bgmEnabled, bgmVolume } = usePrefs.getState();
  return bgmEnabled && !bgmDucked ? bgmVolume * 0.42 : 0;
}

function canPlaySfx(): boolean {
  if (!usePrefs.getState().sfxEnabled) return false;
  if (usePrefs.getState().sfxVolume <= 0) return false;
  const c = ensureContext();
  if (!c || !sfxGain) return false;
  if (c.state === 'suspended') {
    void c.resume().catch(() => {});
  }
  return c.state === 'running';
}

function playNoiseBurst(
  c: AudioContext,
  dest: AudioNode,
  startAt: number,
  duration: number,
  freqStart: number,
  freqEnd: number,
  q: number,
  gainPeak: number,
  type: BiquadFilterType = 'bandpass',
): void {
  if (!noiseBuffer) return;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;

  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.Q.setValueAtTime(q, startAt);
  filter.frequency.setValueAtTime(freqStart, startAt);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
  }

  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, startAt);
  g.gain.linearRampToValueAtTime(gainPeak, startAt + Math.min(0.008, duration * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);

  const offset = Math.random() * 0.5;
  src.start(startAt, offset, duration + 0.02);
  src.stop(startAt + duration + 0.025);
}

function playTone(
  c: AudioContext,
  dest: AudioNode,
  startAt: number,
  duration: number,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  attack = 0.008,
): void {
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, startAt);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startAt + duration);
  }

  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, startAt);
  g.gain.linearRampToValueAtTime(gainPeak, startAt + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(g);
  g.connect(dest);

  osc.start(startAt);
  osc.stop(startAt + duration + 0.03);
}

function playSingleClink(c: AudioContext, dest: AudioNode, at: number, pitch = 1, vol = 0.14): void {
  playTone(c, dest, at, 0.055, 2450 * pitch, 2100 * pitch, vol, 'triangle', 0.002);
  playTone(c, dest, at, 0.04, 4120 * pitch, 3780 * pitch, vol * 0.55, 'sine', 0.002);
  playNoiseBurst(c, dest, at, 0.02, 3200 * pitch, 1800 * pitch, 3.5, vol * 0.35);
}

function playBgmChord(): void {
  const c = ctx;
  if (!c || !bgmGain || c.state !== 'running') return;
  const { bgmEnabled } = usePrefs.getState();
  if (!bgmEnabled || bgmDucked) return;

  const chord = BGM_CHORDS[bgmStep % BGM_CHORDS.length]!;
  bgmStep += 1;
  const now = c.currentTime;

  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(650, now);
  lp.connect(bgmGain);

  chord.forEach((freq, i) => {
    const start = now + i * 0.05;
    playTone(c, lp, start, 3.1, freq, freq, i === 0 ? 0.14 : 0.08, i === 0 ? 'triangle' : 'sine', 0.28);
  });
}

function stopBgmLoop(): void {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (bgmRoomSource) {
    try {
      bgmRoomSource.stop();
    } catch {
      /* already stopped */
    }
    bgmRoomSource = null;
  }
}

export function syncBgmState(): void {
  const level = getBgmLevel();
  const shouldRun = usePrefs.getState().bgmEnabled && !bgmDucked;

  if (!ctx || !bgmGain) {
    if (shouldRun) {
      // Wait for user gesture unlock; sync will re-run on unlock.
      unlockAudio();
    }
    return;
  }

  const now = ctx.currentTime;
  bgmGain.gain.cancelScheduledValues(now);
  bgmGain.gain.setTargetAtTime(level, now, 0.08);

  if (shouldRun && ctx.state === 'running') {
    if (!bgmRoomSource && noiseBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 320;
        const rg = ctx.createGain();
        rg.gain.value = 0.055;
        src.connect(lp);
        lp.connect(rg);
        rg.connect(bgmGain);
        src.start();
        bgmRoomSource = src;
      } catch {
        /* ignore */
      }
    }
    if (!bgmTimer) {
      playBgmChord();
      bgmTimer = setInterval(playBgmChord, 3200);
    }
  } else if (!usePrefs.getState().bgmEnabled) {
    stopBgmLoop();
  }
}

export function syncAudioPrefs(): void {
  if (ctx && sfxGain) {
    const now = ctx.currentTime;
    sfxGain.gain.cancelScheduledValues(now);
    sfxGain.gain.setTargetAtTime(getSfxLevel(), now, 0.02);
  }
  syncBgmState();
}

/** Temporarily duck BGM (e.g. while playing the top-up YouTube video). */
export function setBgmDucked(ducked: boolean): void {
  bgmDucked = ducked;
  syncBgmState();
}

/** Bind one-time user gesture unlock so Chrome/Safari allow Web Audio playback. */
export function unlockAudio(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const activate = () => {
    const c = ensureContext();
    if (c && c.state === 'suspended') {
      void c.resume().then(() => syncAudioPrefs()).catch(() => {});
    } else {
      syncAudioPrefs();
    }
  };

  window.addEventListener('pointerdown', activate, { once: true, passive: true });
  window.addEventListener('keydown', activate, { once: true, passive: true });
}

// Keep Web Audio channel levels synced whenever prefs change.
usePrefs.subscribe(() => {
  try {
    syncAudioPrefs();
  } catch {
    /* ignore */
  }
});

// ── Public SFX API ──────────────────────────────────────────────────────────

export function playShuffle(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 7; i++) {
      const at = now + i * 0.048;
      playNoiseBurst(ctx, sfxGain, at, 0.042, 1300 + i * 110, 2600 + i * 90, 2.2, 0.2);
    }
    playTone(ctx, sfxGain, now + 0.36, 0.07, 160, 75, 0.12, 'triangle', 0.004);
  } catch {
    /* noop */
  }
}

export function playChipClick(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playSingleClink(ctx, sfxGain, ctx.currentTime, 0.96 + Math.random() * 0.1, 0.13);
  } catch {
    /* noop */
  }
}

export function playChipStack(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playSingleClink(ctx, sfxGain, now, 0.96, 0.15);
    playSingleClink(ctx, sfxGain, now + 0.022, 1.08, 0.14);
    playSingleClink(ctx, sfxGain, now + 0.048, 1.19, 0.12);
  } catch {
    /* noop */
  }
}

export function playCardDeal(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playNoiseBurst(ctx, sfxGain, ctx.currentTime, 0.068, 900, 2200, 1.9, 0.14);
  } catch {
    /* noop */
  }
}

export function playCardHover(): void {
  try {
    const nowMs = performance.now();
    if (nowMs - lastHoverAt < 60) return;
    lastHoverAt = nowMs;
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playNoiseBurst(ctx, sfxGain, ctx.currentTime, 0.022, 2400, 3200, 2.8, 0.065);
  } catch {
    /* noop */
  }
}

const FLIP_PITCH = [1.0, 1.12, 1.28] as const;

export function playCardFlip(isSelf = true, flipIndex: 0 | 1 | 2 = 0): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    const pitch = FLIP_PITCH[flipIndex] ?? 1.0;
    const volScale = isSelf ? 1 : 0.48;

    let dest: AudioNode = sfxGain;
    if (!isSelf) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1600, now);
      lp.connect(sfxGain);
      dest = lp;
    }

    // Layer 1: crisp paper slide
    playNoiseBurst(ctx, dest, now, 0.036, 1800 * pitch, 3400 * pitch, 2.1, 0.16 * volScale);
    // Layer 2: mid card snap
    playTone(ctx, dest, now + 0.014, 0.026, 460 * pitch, 190 * pitch, 0.16 * volScale, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}

export function playTimerTick(urgent = false): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    const f = urgent ? 1250 : 880;
    playTone(ctx, sfxGain, now, 0.032, f, f * 0.72, urgent ? 0.16 : 0.1, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}

export function playWin(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((f, i) => {
      const at = now + i * 0.075;
      playTone(ctx!, sfxGain!, at, 0.34, f, f, 0.13, 'triangle', 0.012);
      playTone(ctx!, sfxGain!, at, 0.28, f * 2, f * 2, 0.04, 'sine', 0.012);
    });
  } catch {
    /* noop */
  }
}

export function playLose(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.24, 164.81, 155, 0.14, 'triangle', 0.014);
    playTone(ctx, sfxGain, now + 0.14, 0.38, 130.81, 118, 0.15, 'triangle', 0.016);
  } catch {
    /* noop */
  }
}

export function playCaoJackpot(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;

    // Acoustic tension: dip BGM briefly before the drop
    if (bgmGain && usePrefs.getState().bgmEnabled && !bgmDucked) {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setTargetAtTime(0.01, now, 0.02);
      bgmGain.gain.setTargetAtTime(getBgmLevel(), now + 0.85, 0.25);
    }

    // Sub-bass thud after brief beat
    const hit = now + 0.07;
    playTone(ctx, sfxGain, hit, 0.28, 92, 42, 0.34, 'sine', 0.006);
    playNoiseBurst(ctx, sfxGain, hit, 0.09, 260, 90, 1.4, 0.18, 'lowpass');

    // Warm 1930s brass / golden bell chord (C4 G4 B4 D5 G5)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1950, hit);
    lp.connect(sfxGain);

    [261.63, 392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
      const at = hit + i * 0.032;
      playTone(ctx!, lp, at, 0.65, f, f, 0.085, 'sawtooth', 0.02);
      playTone(ctx!, sfxGain!, at, 0.55, f * 2, f * 2, 0.04, 'sine', 0.01);
    });
  } catch {
    /* noop */
  }
}

export function playTableSlam(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.22, 130, 38, 0.42, 'sine', 0.003);
    playNoiseBurst(ctx, sfxGain, now, 0.16, 480, 110, 1.1, 0.34, 'lowpass');
    playNoiseBurst(ctx, sfxGain, now, 0.035, 1600, 650, 1.8, 0.16);
  } catch {
    /* noop */
  }
}

export function playChipRollTick(step: number): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const n = Math.min(Math.max(step, 0), 20);
    const freq = 920 + n * 48;
    playTone(ctx, sfxGain, ctx.currentTime, 0.016, freq, freq * 0.9, 0.065, 'triangle', 0.001);
  } catch {
    /* noop */
  }
}

export function playChatPop(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.075, 580, 820, 0.09, 'sine', 0.005);
  } catch {
    /* noop */
  }
}

export function playReaction(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.09, 680, 1020, 0.08, 'triangle', 0.004);
  } catch {
    /* noop */
  }
}

export function playUiClick(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playTone(ctx, sfxGain, ctx.currentTime, 0.032, 740, 520, 0.085, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}
