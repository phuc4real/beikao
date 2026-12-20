import type { RoomConfig } from './types';

export type RoomPresetId = 'basic' | 'highstakes' | 'rua_fast';

export interface RoomPreset {
  id: RoomPresetId;
  label: string;
  desc: string;
  config: Pick<RoomConfig, 'mode' | 'minBet' | 'maxBet' | 'bettingSeconds' | 'baTienPayout' | 'caoPayout'>;
}

/**
 * Shared quick rule presets used by both CreateRoomModal (HomePage) and
 * SettingsModal (in-room host lobby settings).
 */
export const ROOM_PRESETS: readonly RoomPreset[] = [
  {
    id: 'basic',
    label: 'Vui vẻ (1×)',
    desc: 'Cào cái cơ bản · cược 10–500 · 15s',
    config: {
      mode: 'CAO_CAI',
      minBet: 10,
      maxBet: 500,
      bettingSeconds: 15,
      baTienPayout: 1,
      caoPayout: 1,
    },
  },
  {
    id: 'highstakes',
    label: 'Sát phạt (×2)',
    desc: 'Ba Tiên ×2 · Cào 9 ×1.5 · cược 20–1.000',
    config: {
      mode: 'CAO_CAI',
      minBet: 20,
      maxBet: 1000,
      bettingSeconds: 15,
      baTienPayout: 2,
      caoPayout: 1.5,
    },
  },
  {
    id: 'rua_fast',
    label: 'Cào Rùa nhanh',
    desc: 'Góp hũ 50/người · 10s chốt cược',
    config: {
      mode: 'CAO_RUA',
      minBet: 50,
      maxBet: 500,
      bettingSeconds: 10,
      baTienPayout: 1,
      caoPayout: 1,
    },
  },
] as const;
