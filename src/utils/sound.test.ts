import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePrefs } from './prefs';
import {
  playCaoJackpot,
  playCardDeal,
  playCardFlip,
  playCardHover,
  playChatPop,
  playChipClick,
  playChipRollTick,
  playChipStack,
  playLose,
  playReaction,
  playShuffle,
  playTableSlam,
  playTimerTick,
  playUiClick,
  playWin,
  setBgmDucked,
  setBgmScene,
  stopStinger,
  syncAudioPrefs,
  unlockAudio,
} from './sound';

const store = new Map<string, string>();
const memoryStorage: Storage = {
  get length() {
    return store.size;
  },
  clear: () => store.clear(),
  getItem: (k: string) => store.get(k) ?? null,
  key: (i: number) => [...store.keys()][i] ?? null,
  removeItem: (k: string) => {
    store.delete(k);
  },
  setItem: (k: string, v: string) => {
    store.set(k, v);
  },
};
vi.stubGlobal('localStorage', memoryStorage);

describe('sound & audio prefs', () => {
  beforeEach(() => {
    memoryStorage.clear();
    usePrefs.setState({
      cardBack: 'drum',
      chipStyle: 'classic',
      table3d: true,
      sfxEnabled: true,
      sfxVolume: 0.75,
      bgmEnabled: false,
      bgmVolume: 0.32,
    });
  });

  it('calls every SFX and BGM helper safely without AudioContext', () => {
    expect(() => {
      unlockAudio();
      setBgmScene('menu');
      setBgmScene('lobby');
      setBgmScene('table');
      setBgmScene('party');
      setBgmScene('menu');
      syncAudioPrefs();
      setBgmDucked(true);
      setBgmDucked(false);
      playShuffle();
      playChipClick();
      playChipStack();
      playCardDeal();
      playCardHover();
      playCardFlip(true, 0);
      playCardFlip(true, 1);
      playCardFlip(false, 2);
      playTimerTick(false);
      playTimerTick(true);
      playWin();
      playLose();
      playCaoJackpot();
      stopStinger();
      playTableSlam();
      playChipRollTick(5);
      playChatPop();
      playReaction();
      playUiClick();
    }).not.toThrow();
  });

  it('persists audio prefs and clamps volume within [0, 1]', () => {
    usePrefs.getState().setSfxEnabled(false);
    usePrefs.getState().setSfxVolume(1.8);
    usePrefs.getState().setBgmEnabled(true);
    usePrefs.getState().setBgmVolume(-0.5);

    const s = usePrefs.getState();
    expect(s.sfxEnabled).toBe(false);
    expect(s.sfxVolume).toBe(1);
    expect(s.bgmEnabled).toBe(true);
    expect(s.bgmVolume).toBe(0);

    const saved = JSON.parse(localStorage.getItem('beikao.uiPrefs') ?? '{}');
    expect(saved.sfxEnabled).toBe(false);
    expect(saved.sfxVolume).toBe(1);
    expect(saved.bgmEnabled).toBe(true);
    expect(saved.bgmVolume).toBe(0);
  });
});
