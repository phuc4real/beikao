import { create } from 'zustand';

/**
 * Client-only cosmetic & audio preferences.
 * Persisted per browser in localStorage — never part of the protocol.
 */

export type CardBackDesign = 'drum' | 'phoenix' | 'lotus';
export type ChipStyle = 'classic' | 'gold' | 'jade';

export const CARD_BACKS: readonly CardBackDesign[] = ['drum', 'phoenix', 'lotus'];
export const CHIP_STYLES: readonly ChipStyle[] = ['classic', 'gold', 'jade'];

function clampVolume(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(1, Math.max(0, v));
}

interface PersistedPrefs {
  cardBack: CardBackDesign;
  chipStyle: ChipStyle;
  table3d: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  bgmEnabled: boolean;
  bgmVolume: number;
  autoReady: boolean;
}

interface PrefsState extends PersistedPrefs {
  setCardBack: (d: CardBackDesign) => void;
  setChipStyle: (c: ChipStyle) => void;
  setTable3d: (on: boolean) => void;
  setSfxEnabled: (on: boolean) => void;
  setSfxVolume: (v: number) => void;
  setBgmEnabled: (on: boolean) => void;
  setBgmVolume: (v: number) => void;
  setAutoReady: (on: boolean) => void;
}

const KEY = 'beikao.uiPrefs';

const DEFAULTS: PersistedPrefs = {
  cardBack: 'drum',
  chipStyle: 'classic',
  table3d: true,
  sfxEnabled: true,
  sfxVolume: 0.85,
  bgmEnabled: false,
  bgmVolume: 0.68,
  autoReady: false,
};

function load(): PersistedPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Record<string, unknown>>;
      return {
        cardBack: CARD_BACKS.includes(p.cardBack as CardBackDesign) ? (p.cardBack as CardBackDesign) : DEFAULTS.cardBack,
        chipStyle: CHIP_STYLES.includes(p.chipStyle as ChipStyle) ? (p.chipStyle as ChipStyle) : DEFAULTS.chipStyle,
        table3d: typeof p.table3d === 'boolean' ? p.table3d : DEFAULTS.table3d,
        sfxEnabled: typeof p.sfxEnabled === 'boolean' ? p.sfxEnabled : DEFAULTS.sfxEnabled,
        sfxVolume: clampVolume(p.sfxVolume, DEFAULTS.sfxVolume),
        bgmEnabled: typeof p.bgmEnabled === 'boolean' ? p.bgmEnabled : DEFAULTS.bgmEnabled,
        bgmVolume: clampVolume(p.bgmVolume, DEFAULTS.bgmVolume),
        autoReady: typeof p.autoReady === 'boolean' ? p.autoReady : DEFAULTS.autoReady,
      };
    }
  } catch {
    /* storage unavailable / corrupt — fall through to defaults */
  }
  return { ...DEFAULTS };
}

function persist(s: PersistedPrefs): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cardBack: s.cardBack,
        chipStyle: s.chipStyle,
        table3d: s.table3d,
        sfxEnabled: s.sfxEnabled,
        sfxVolume: s.sfxVolume,
        bgmEnabled: s.bgmEnabled,
        bgmVolume: s.bgmVolume,
        autoReady: s.autoReady,
      }),
    );
  } catch {
    /* degrade silently */
  }
}

export const usePrefs = create<PrefsState>((set, get) => ({
  ...load(),
  setCardBack: (cardBack) => {
    set({ cardBack });
    persist(get());
  },
  setChipStyle: (chipStyle) => {
    set({ chipStyle });
    persist(get());
  },
  setTable3d: (table3d) => {
    set({ table3d });
    persist(get());
  },
  setSfxEnabled: (sfxEnabled) => {
    set({ sfxEnabled });
    persist(get());
  },
  setSfxVolume: (sfxVolume) => {
    set({ sfxVolume: clampVolume(sfxVolume, DEFAULTS.sfxVolume) });
    persist(get());
  },
  setBgmEnabled: (bgmEnabled) => {
    set({ bgmEnabled });
    persist(get());
  },
  setBgmVolume: (bgmVolume) => {
    set({ bgmVolume: clampVolume(bgmVolume, DEFAULTS.bgmVolume) });
    persist(get());
  },
  setAutoReady: (autoReady) => {
    set({ autoReady });
    persist(get());
  },
}));
