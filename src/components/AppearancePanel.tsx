import type { CSSProperties } from 'react';
import { Panel } from '@/components/ui';
import { IconCards2D, IconCube3D, IconPalette, IconVolumeOn } from '@/components/Icons';
import { CardBack } from '@/components/cards/CardBack';
import { CARD_BACKS, CHIP_STYLES, usePrefs, type CardBackDesign, type ChipStyle } from '@/utils/prefs';

const BACK_LABEL: Record<CardBackDesign, string> = {
  drum: 'Trống đồng',
  phoenix: 'Phượng hoàng',
  lotus: 'Hoa sen',
};
const CHIP_LABEL: Record<ChipStyle, string> = {
  classic: 'Cổ điển',
  gold: 'Vàng',
  jade: 'Ngọc',
};

/** Personal cosmetic settings (card back + chip style) — localStorage only. */
export function AppearancePanel() {
  const cardBack = usePrefs((s) => s.cardBack);
  const chipStyle = usePrefs((s) => s.chipStyle);
  const table3d = usePrefs((s) => s.table3d);
  const sfxEnabled = usePrefs((s) => s.sfxEnabled);
  const sfxVolume = usePrefs((s) => s.sfxVolume);
  const bgmEnabled = usePrefs((s) => s.bgmEnabled);
  const bgmVolume = usePrefs((s) => s.bgmVolume);
  const setCardBack = usePrefs((s) => s.setCardBack);
  const setChipStyle = usePrefs((s) => s.setChipStyle);
  const setTable3d = usePrefs((s) => s.setTable3d);
  const setSfxEnabled = usePrefs((s) => s.setSfxEnabled);
  const setSfxVolume = usePrefs((s) => s.setSfxVolume);
  const setBgmEnabled = usePrefs((s) => s.setBgmEnabled);
  const setBgmVolume = usePrefs((s) => s.setBgmVolume);

  return (
    <Panel gilt className="w-72 space-y-4">
      <h3 className="flex items-center gap-2 font-display font-bold text-gold">
        <IconPalette size={17} />
        <span>Giao diện</span>
      </h3>

      <div className="space-y-2">
        <div className="text-[10px] uppercase tracking-wider text-pearl/55">Mặt sau bài</div>
        <div className="flex gap-3">
          {CARD_BACKS.map((d) => (
            <button
              key={d}
              onClick={() => setCardBack(d)}
              aria-pressed={cardBack === d}
              title={BACK_LABEL[d]}
              className={`relative overflow-hidden rounded-md transition ${
                cardBack === d ? 'ring-2 ring-gold-light' : 'opacity-70 hover:opacity-100'
              }`}
              style={{ '--w': '46px', width: 46, height: 64 } as CSSProperties}
            >
              <CardBack design={d} />
            </button>
          ))}
        </div>
        <div className="text-xs text-pearl/60">{BACK_LABEL[cardBack]}</div>
      </div>

      <div className="space-y-2">
        <div className="text-[10px] uppercase tracking-wider text-pearl/55">Kiểu chip cược</div>
        <div className="flex gap-3">
          {CHIP_STYLES.map((s) => (
            <button
              key={s}
              onClick={() => setChipStyle(s)}
              aria-pressed={chipStyle === s}
              title={CHIP_LABEL[s]}
              className={`chip-btn ${s} ${chipStyle === s ? 'sel' : ''}`}
            >
              <span className="chip-face">{s === chipStyle ? '✓' : ''}</span>
            </button>
          ))}
        </div>
        <div className="text-xs text-pearl/60">{CHIP_LABEL[chipStyle]}</div>
      </div>

      <div className="space-y-2 border-t border-gold/20 pt-3">
        <div className="text-[10px] uppercase tracking-wider text-pearl/55">Chế độ bàn bài</div>
        <div className="flex gap-2">
          <button
            onClick={() => setTable3d(true)}
            aria-pressed={table3d}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              table3d ? 'btn-gold' : 'btn-ghost'
            }`}
          >
            <IconCube3D size={14} />
            <span>Sảnh 3D</span>
          </button>
          <button
            onClick={() => setTable3d(false)}
            aria-pressed={!table3d}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              !table3d ? 'btn-gold' : 'btn-ghost'
            }`}
          >
            <IconCards2D size={14} />
            <span>2D nhẹ</span>
          </button>
        </div>
      </div>

      <div className="space-y-3 border-t border-gold/20 pt-3">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-pearl/55">
          <IconVolumeOn size={13} className="text-gold/80" />
          <span>Âm thanh</span>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-pearl/85">
              <input
                type="checkbox"
                checked={sfxEnabled}
                onChange={(e) => setSfxEnabled(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#d9b25e]"
              />
              Hiệu ứng (SFX)
            </label>
            <span className="font-mono text-[11px] text-gold/80">{Math.round(sfxVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(sfxVolume * 100)}
            disabled={!sfxEnabled}
            onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
            className="h-1.5 w-full cursor-pointer accent-[#d9b25e] disabled:opacity-40"
            aria-label="Âm lượng hiệu ứng"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-pearl/85">
              <input
                type="checkbox"
                checked={bgmEnabled}
                onChange={(e) => setBgmEnabled(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#d9b25e]"
              />
              Nhạc nền Salon 1930s
            </label>
            <span className="font-mono text-[11px] text-gold/80">{Math.round(bgmVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(bgmVolume * 100)}
            disabled={!bgmEnabled}
            onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
            className="h-1.5 w-full cursor-pointer accent-[#d9b25e] disabled:opacity-40"
            aria-label="Âm lượng nhạc nền"
          />
        </div>
      </div>
    </Panel>
  );
}
