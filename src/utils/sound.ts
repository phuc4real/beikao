/**
 * Hybrid audio engine for Beikao:
 * - Streams real 1930s Shanghai Jazz BGM tracks (/audio/bgm-*.mp3) with smooth
 *   crossfades across Home/Lobby (2-track lounge playlist), Table, and Party modes,
 *   falling back automatically to the procedural Web Audio lounge loop if offline.
 * - Plays decoded Flow Music stingers (/audio/stinger-*.mp3) for Ba Tiên, Win, and
 *   Lose through the master DynamicsCompressor bus with automatic BGM ducking,
 *   plus tactile procedural Web Audio foley (card slide/snap, ceramic chip clinks,
 *   wooden table slam, pitch-escalating card flips).
 *
 * Safe in headless / jsdom / pre-interaction browsers: never throws.
 */
import { usePrefs } from './prefs';

export type BgmScene = 'menu' | 'lobby' | 'table' | 'party';
type StingerKey = 'baTien' | 'win' | 'lose';

type AudioCtxCtor = typeof AudioContext;

const MENU_BGM_URLS = ['/audio/bgm-menu-1.mp3', '/audio/bgm-menu-2.mp3'] as const;
const SCENE_BGM_URL: Record<'table' | 'party', string> = {
  table: '/audio/bgm-table.mp3',
  party: '/audio/bgm-party.mp3',
};
/** Keep BGM full on the Home showcase and politely softer inside a room (under SFX & stingers). */
const SCENE_BGM_GAIN: Record<BgmScene, number> = {
  menu: 0.92,
  lobby: 0.42,
  table: 0.4,
  party: 0.42,
};
const STINGER_URLS: Record<StingerKey, string> = {
  baTien: '/audio/stinger-ba-tien.mp3',
  win: '/audio/stinger-win.mp3',
  lose: '/audio/stinger-lose.mp3',
};

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let bgmGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let unlockBound = false;
let bgmDucked = false;
let bgmStingerDuck = false;
let stingerDuckTimer: ReturnType<typeof setTimeout> | null = null;
let bgmTimer: ReturnType<typeof setInterval> | null = null;
let bgmStep = 0;
let bgmRoomSource: AudioBufferSourceNode | null = null;
let lastHoverAt = 0;

// Real MP3 BGM streaming state
let currentScene: BgmScene = 'menu';
let menuTrackIdx = 0;
let activeBgmUrl: string | null = null;
let activeAudio: HTMLAudioElement | null = null;
let bgmFadeRaf: number | null = null;
let bgmFileFailed = false;

// Decoded stinger AudioBuffer cache (lazy-loaded on unlock / first playback)
const stingerBuffers = new Map<StingerKey, AudioBuffer>();
const stingerLoading = new Set<StingerKey>();

// 1930s Shanghai salon lounge progression: Cmaj7 – Am7 – Dm7 – G7 (with walking bass roots)
const BGM_BARS: ReadonlyArray<{ bass: readonly number[]; chord: readonly number[] }> = [
  { bass: [65.41, 82.41, 98.0, 123.47], chord: [261.63, 329.63, 392.0, 493.88] }, // Cmaj7
  { bass: [55.0, 65.41, 82.41, 98.0], chord: [220.0, 261.63, 329.63, 392.0] }, // Am7
  { bass: [73.42, 87.31, 110.0, 130.81], chord: [293.66, 349.23, 440.0, 523.25] }, // Dm7
  { bass: [49.0, 61.74, 73.42, 92.5], chord: [246.94, 293.66, 349.23, 392.0] }, // G7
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
    masterGain.gain.value = 1.0;

    // Gentle master compressor keeps BGM + SFX warm, audible, and clip-free.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;
    masterGain.connect(comp);
    comp.connect(ctx.destination);

    sfxGain = ctx.createGain();
    sfxGain.gain.value = getSfxLevel();
    sfxGain.connect(masterGain);

    bgmGain = ctx.createGain();
    bgmGain.gain.value = getBgmLevel();
    bgmGain.connect(masterGain);

    // Reusable 1-second white noise buffer for all paper/wood/brush foley.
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
  return sfxEnabled ? sfxVolume * 1.15 : 0;
}

function isMenuPlaylistScene(scene: BgmScene): boolean {
  return scene === 'menu' || scene === 'lobby';
}

function getBgmLevel(): number {
  const { bgmEnabled, bgmVolume } = usePrefs.getState();
  if (!bgmEnabled || bgmDucked) return 0;
  const base = bgmVolume * SCENE_BGM_GAIN[currentScene];
  return bgmStingerDuck ? base * 0.25 : base;
}

function getTargetBgmUrl(): string {
  if (isMenuPlaylistScene(currentScene)) {
    return MENU_BGM_URLS[menuTrackIdx % MENU_BGM_URLS.length]!;
  }
  return SCENE_BGM_URL[currentScene as 'table' | 'party'];
}

function canUseHtmlAudio(): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || bgmFileFailed) return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return false;
  return true;
}

function cancelBgmFade(): void {
  if (bgmFadeRaf !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(bgmFadeRaf);
  }
  bgmFadeRaf = null;
}

function fadeAudioElement(el: HTMLAudioElement, targetVol: number, durationMs: number, onDone?: () => void): void {
  const clamped = Math.max(0, Math.min(1, targetVol));
  if (typeof requestAnimationFrame !== 'function' || durationMs <= 0) {
    el.volume = clamped;
    onDone?.();
    return;
  }
  const startVol = el.volume;
  const startAt = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - startAt) / durationMs);
    el.volume = Math.max(0, Math.min(1, startVol + (clamped - startVol) * t));
    if (t < 1) {
      bgmFadeRaf = requestAnimationFrame(step);
    } else {
      bgmFadeRaf = null;
      onDone?.();
    }
  };
  bgmFadeRaf = requestAnimationFrame(step);
}

function fadeOutAndDispose(el: HTMLAudioElement, durationMs = 450): void {
  const dispose = () => {
    el.pause();
    el.removeAttribute('src');
    try {
      el.load();
    } catch {
      /* ignore */
    }
  };
  if (typeof requestAnimationFrame !== 'function' || el.paused) {
    dispose();
    return;
  }
  const startVol = el.volume;
  const startAt = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - startAt) / durationMs);
    el.volume = Math.max(0, startVol * (1 - t));
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      dispose();
    }
  };
  requestAnimationFrame(step);
}

function startOrCrossfadeBgmAudio(): void {
  if (!canUseHtmlAudio()) return;
  const targetUrl = getTargetBgmUrl();
  const targetVol = getBgmLevel();

  if (activeAudio && activeBgmUrl === targetUrl) {
    activeAudio.loop = !isMenuPlaylistScene(currentScene);
    if (activeAudio.paused && targetVol > 0) {
      activeAudio.volume = Math.min(targetVol, 0.08);
      void Promise.resolve(activeAudio.play())
        .then(() => {
          if (activeAudio && activeBgmUrl === targetUrl) {
            cancelBgmFade();
            fadeAudioElement(activeAudio, getBgmLevel(), 380);
          }
        })
        .catch(() => {
          /* Autoplay blocked until next user gesture */
        });
    } else {
      cancelBgmFade();
      fadeAudioElement(activeAudio, targetVol, 420);
    }
    return;
  }

  // Crossfade to the new track
  cancelBgmFade();
  if (activeAudio) {
    const prev = activeAudio;
    activeAudio = null;
    activeBgmUrl = null;
    fadeOutAndDispose(prev, 520);
  }

  try {
    const audio = new Audio(targetUrl);
    audio.preload = 'auto';
    audio.loop = !isMenuPlaylistScene(currentScene);
    audio.volume = Math.min(targetVol, 0.08);

    audio.addEventListener('error', () => {
      // Ignore errors from disposed/replaced audio elements
      if (activeAudio !== audio) return;
      activeAudio = null;
      activeBgmUrl = null;
      bgmFileFailed = true;
      syncBgmState();
    });

    if (isMenuPlaylistScene(currentScene)) {
      audio.addEventListener('ended', () => {
        if (activeAudio !== audio || !isMenuPlaylistScene(currentScene)) return;
        menuTrackIdx = (menuTrackIdx + 1) % MENU_BGM_URLS.length;
        activeAudio = null;
        activeBgmUrl = null;
        syncBgmState();
      });
    }

    activeAudio = audio;
    activeBgmUrl = targetUrl;

    void Promise.resolve(audio.play())
      .then(() => {
        if (activeAudio === audio) {
          cancelBgmFade();
          fadeAudioElement(audio, getBgmLevel(), 550);
        }
      })
      .catch(() => {
        /* Waiting for user interaction gesture; unlockAudio() will retry */
      });
  } catch {
    bgmFileFailed = true;
  }
}

function loadStinger(key: StingerKey): void {
  if (stingerBuffers.has(key) || stingerLoading.has(key)) return;
  if (typeof fetch !== 'function') return;
  const c = ensureContext();
  if (!c) return;
  stingerLoading.add(key);
  void fetch(STINGER_URLS[key])
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    })
    .then((buf) => c.decodeAudioData(buf))
    .then((decoded) => {
      stingerBuffers.set(key, decoded);
    })
    .catch(() => {
      /* Fallback to procedural Web Audio stinger */
    })
    .finally(() => {
      stingerLoading.delete(key);
    });
}

function preloadStingers(): void {
  loadStinger('baTien');
  loadStinger('win');
  loadStinger('lose');
}

function duckBgmTemporarily(ms: number): void {
  bgmStingerDuck = true;
  if (stingerDuckTimer) clearTimeout(stingerDuckTimer);
  syncBgmState();
  stingerDuckTimer = setTimeout(() => {
    stingerDuckTimer = null;
    bgmStingerDuck = false;
    syncBgmState();
  }, ms);
}

function playDecodedStinger(key: StingerKey, gainScale: number, duckMs: number): boolean {
  const buf = stingerBuffers.get(key);
  if (!buf || !ctx || !sfxGain) {
    loadStinger(key);
    return false;
  }
  try {
    duckBgmTemporarily(duckMs);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(sfxGain);
    src.start(ctx.currentTime);
    return true;
  } catch {
    return false;
  }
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

function playSingleClink(c: AudioContext, dest: AudioNode, at: number, pitch = 1, vol = 0.2): void {
  playTone(c, dest, at, 0.058, 2450 * pitch, 2100 * pitch, vol, 'triangle', 0.002);
  playTone(c, dest, at, 0.042, 4120 * pitch, 3780 * pitch, vol * 0.58, 'sine', 0.002);
  playNoiseBurst(c, dest, at, 0.022, 3200 * pitch, 1800 * pitch, 3.5, vol * 0.38);
}

/** One bar (2.8s) of warm 1930s Shanghai salon lounge jazz: Rhodes chords + walking upright bass + swing brush. */
function playBgmBar(): void {
  const c = ctx;
  if (!c || !bgmGain || c.state !== 'running') return;
  const { bgmEnabled } = usePrefs.getState();
  if (!bgmEnabled || bgmDucked) return;

  const bar = BGM_BARS[bgmStep % BGM_BARS.length]!;
  bgmStep += 1;
  const now = c.currentTime;
  const beat = 0.7; // ~86 BPM relaxed salon lounge tempo

  // Warm piano/Rhodes bus
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1450, now);
  lp.connect(bgmGain);

  // Sustained chord comp on beat 1 + gentle syncopated comp on beat 2.66
  bar.chord.forEach((freq, i) => {
    playTone(c, lp, now + i * 0.035, beat * 2.6, freq, freq, i === 0 ? 0.19 : 0.14, 'triangle', 0.06);
    playTone(c, lp, now + beat * 2.5 + i * 0.02, beat * 1.4, freq, freq, 0.1, 'sine', 0.04);
  });

  // Plucky upright walking bass on all 4 beats
  bar.bass.forEach((bf, b) => {
    const at = now + b * beat;
    playTone(c, bgmGain!, at, beat * 0.85, bf, bf * 0.995, 0.28, 'triangle', 0.015);
    playTone(c, bgmGain!, at, beat * 0.6, bf * 2, bf * 1.98, 0.09, 'sine', 0.01);
  });

  // Subtle swing brushed snare on beats 2 & 4 + light swung skip
  playNoiseBurst(c, bgmGain, now + beat * 1, 0.09, 3600, 2200, 1.4, 0.055);
  playNoiseBurst(c, bgmGain, now + beat * 2.66, 0.055, 4200, 2800, 1.8, 0.035);
  playNoiseBurst(c, bgmGain, now + beat * 3, 0.09, 3600, 2200, 1.4, 0.055);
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

  if (canUseHtmlAudio()) {
    // Keep procedural synth stopped whenever real MP3 streaming is active
    stopBgmLoop();
    if (shouldRun) {
      startOrCrossfadeBgmAudio();
    } else if (activeAudio) {
      cancelBgmFade();
      const target = activeAudio;
      if (!usePrefs.getState().bgmEnabled) {
        fadeAudioElement(target, 0, 260, () => {
          if (!usePrefs.getState().bgmEnabled) target.pause();
        });
      } else {
        // Temporarily ducked (e.g. YouTube top-up modal)
        fadeAudioElement(target, 0, 200);
      }
    }
    return;
  }

  // Procedural Web Audio fallback (headless / offline / missing MP3s)
  if (!ctx || !bgmGain) {
    if (shouldRun) unlockAudio();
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
        lp.frequency.value = 340;
        const rg = ctx.createGain();
        rg.gain.value = 0.05;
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
      playBgmBar();
      bgmTimer = setInterval(playBgmBar, 2800);
    }
  } else if (!usePrefs.getState().bgmEnabled) {
    stopBgmLoop();
  }
}

/** Switch active BGM scene ('menu' | 'table' | 'party') with smooth crossfade. */
export function setBgmScene(scene: BgmScene): void {
  if (currentScene === scene) return;
  currentScene = scene;
  syncBgmState();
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

/** Bind user-gesture unlock so Chrome/Safari allow Web Audio & BGM playback on first interaction. */
export function unlockAudio(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;

  const activate = () => {
    const needsCtx = !ctx || ctx.state !== 'running';
    const wantsBgm = usePrefs.getState().bgmEnabled && !bgmDucked;
    const needsBgm = wantsBgm && canUseHtmlAudio() && (!activeAudio || activeAudio.paused);
    if (!needsCtx && !needsBgm) return;

    const c = ensureContext();
    preloadStingers();
    if (c && c.state === 'suspended') {
      void c.resume().then(() => syncAudioPrefs()).catch(() => {});
    }
    syncAudioPrefs();
  };

  window.addEventListener('pointerdown', activate, { passive: true });
  window.addEventListener('click', activate, { passive: true });
  window.addEventListener('keydown', activate, { passive: true });
}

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
      playNoiseBurst(ctx, sfxGain, at, 0.044, 1300 + i * 110, 2600 + i * 90, 2.2, 0.28);
    }
    playTone(ctx, sfxGain, now + 0.36, 0.08, 165, 72, 0.18, 'triangle', 0.004);
  } catch {
    /* noop */
  }
}

export function playChipClick(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playSingleClink(ctx, sfxGain, ctx.currentTime, 0.96 + Math.random() * 0.1, 0.19);
  } catch {
    /* noop */
  }
}

export function playChipStack(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playSingleClink(ctx, sfxGain, now, 0.96, 0.22);
    playSingleClink(ctx, sfxGain, now + 0.022, 1.08, 0.2);
    playSingleClink(ctx, sfxGain, now + 0.048, 1.19, 0.18);
  } catch {
    /* noop */
  }
}

export function playCardDeal(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playNoiseBurst(ctx, sfxGain, ctx.currentTime, 0.072, 950, 2300, 1.9, 0.2);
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
    playNoiseBurst(ctx, sfxGain, ctx.currentTime, 0.024, 2400, 3200, 2.6, 0.095);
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
    const volScale = isSelf ? 1.0 : 0.52;

    let dest: AudioNode = sfxGain;
    if (!isSelf) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, now);
      lp.connect(sfxGain);
      dest = lp;
    }

    // Layer 1: crisp paper slide
    playNoiseBurst(ctx, dest, now, 0.038, 1800 * pitch, 3400 * pitch, 2.0, 0.23 * volScale);
    // Layer 2: mid card snap
    playTone(ctx, dest, now + 0.014, 0.028, 480 * pitch, 195 * pitch, 0.23 * volScale, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}

export function playTimerTick(urgent = false): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    const f = urgent ? 1280 : 900;
    playTone(ctx, sfxGain, now, 0.035, f, f * 0.72, urgent ? 0.23 : 0.14, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}

export function playWin(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    if (playDecodedStinger('win', 0.88, 2500)) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((f, i) => {
      const at = now + i * 0.075;
      playTone(ctx!, sfxGain!, at, 0.38, f, f, 0.2, 'triangle', 0.012);
      playTone(ctx!, sfxGain!, at, 0.32, f * 2, f * 2, 0.065, 'sine', 0.012);
    });
  } catch {
    /* noop */
  }
}

export function playLose(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    if (playDecodedStinger('lose', 0.85, 2500)) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.26, 164.81, 155, 0.21, 'triangle', 0.014);
    playTone(ctx, sfxGain, now + 0.14, 0.42, 130.81, 118, 0.22, 'triangle', 0.016);
  } catch {
    /* noop */
  }
}

export function playCaoJackpot(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    if (playDecodedStinger('baTien', 0.96, 3600)) return;
    const now = ctx.currentTime;

    // Acoustic tension: dip BGM briefly before the drop
    if (bgmGain && usePrefs.getState().bgmEnabled && !bgmDucked) {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setTargetAtTime(0.02, now, 0.02);
      bgmGain.gain.setTargetAtTime(getBgmLevel(), now + 0.9, 0.25);
    }

    // Sub-bass thud after brief beat
    const hit = now + 0.07;
    playTone(ctx, sfxGain, hit, 0.3, 94, 42, 0.45, 'sine', 0.006);
    playNoiseBurst(ctx, sfxGain, hit, 0.1, 280, 90, 1.4, 0.24, 'lowpass');

    // Warm 1930s brass / golden bell chord (C4 G4 B4 D5 G5)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2100, hit);
    lp.connect(sfxGain);

    [261.63, 392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
      const at = hit + i * 0.032;
      playTone(ctx!, lp, at, 0.72, f, f, 0.13, 'sawtooth', 0.02);
      playTone(ctx!, sfxGain!, at, 0.62, f * 2, f * 2, 0.06, 'sine', 0.01);
    });
  } catch {
    /* noop */
  }
}

export function playTableSlam(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.24, 135, 38, 0.55, 'sine', 0.003);
    playNoiseBurst(ctx, sfxGain, now, 0.18, 520, 110, 1.1, 0.44, 'lowpass');
    playNoiseBurst(ctx, sfxGain, now, 0.04, 1650, 650, 1.8, 0.22);
  } catch {
    /* noop */
  }
}

export function playChipRollTick(step: number): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const n = Math.min(Math.max(step, 0), 20);
    const freq = 920 + n * 48;
    playTone(ctx, sfxGain, ctx.currentTime, 0.018, freq, freq * 0.9, 0.095, 'triangle', 0.001);
  } catch {
    /* noop */
  }
}

export function playChatPop(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.08, 580, 820, 0.13, 'sine', 0.005);
  } catch {
    /* noop */
  }
}

export function playReaction(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    const now = ctx.currentTime;
    playTone(ctx, sfxGain, now, 0.095, 680, 1020, 0.12, 'triangle', 0.004);
  } catch {
    /* noop */
  }
}

export function playUiClick(): void {
  try {
    if (!canPlaySfx() || !ctx || !sfxGain) return;
    playTone(ctx, sfxGain, ctx.currentTime, 0.036, 760, 540, 0.12, 'triangle', 0.002);
  } catch {
    /* noop */
  }
}
