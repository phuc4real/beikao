import { useState } from 'react';
import { selectMe, useGame } from '@/app/store/store';
import { Button } from '@/components/ui';
import { IconMask } from '@/components/Icons';
import { ROOM_PRESETS } from '@/features/room/presets';
import { formatChips } from '@/utils/money';
import type { RoomConfig } from '@/features/room/types';

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="flex items-center justify-between gap-3">
      <span className="text-sm text-pearl/70">{label}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="lq-input w-24 px-2 py-1.5 text-right"
        />
        {suffix && <span className="text-sm text-pearl/40">{suffix}</span>}
      </span>
    </label>
  );
}

export function SettingsModal({ config, onClose }: { config: RoomConfig; onClose: () => void }) {
  const updateConfig = useGame((s) => s.updateConfig);
  const me = useGame(selectMe);
  const [draft, setDraft] = useState<RoomConfig>(config);
  const ruaCap = draft.mode === 'CAO_RUA' && me ? Math.max(1, me.balance) : 100000;
  const ruaOverBalance = draft.mode === 'CAO_RUA' && me != null && draft.minBet > me.balance;

  const set = <K extends keyof RoomConfig>(key: K, value: RoomConfig[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const save = () => {
    const safeMinBet = Math.min(ruaCap, Math.max(1, Math.round(draft.minBet)));
    updateConfig({
      mode: draft.mode,
      minBet: safeMinBet,
      maxBet: Math.max(safeMinBet, Math.round(draft.maxBet)),
      bettingSeconds: Math.min(120, Math.max(5, Math.round(draft.bettingSeconds))),
      startingBalance: Math.max(1, Math.round(draft.startingBalance)),
      baTienPayout: Math.min(10, Math.max(1, draft.baTienPayout)),
      caoPayout: Math.min(10, Math.max(1, draft.caoPayout)),
      maxPlayers: Math.min(16, Math.max(2, Math.round(draft.maxPlayers))),
      allowRebuy: draft.allowRebuy,
      partyMode: !!draft.partyMode,
    });
    onClose();
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="panel panel-gilt w-full max-w-sm space-y-4 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-display text-lg font-bold">Cài đặt phòng</h2>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gold/80">Preset nhanh</div>
          <div className="flex flex-wrap gap-1.5">
            {ROOM_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDraft((d) => ({ ...d, ...p.config }))}
                title={p.desc}
                className="btn-ghost rounded-[3px] px-2.5 py-1 text-[11px] font-bold"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3">
          <span className="text-sm text-pearl/70">Chế độ</span>
          <select
            value={draft.mode}
            onChange={(e) => set('mode', e.target.value as RoomConfig['mode'])}
            className="lq-input px-2 py-1.5"
          >
            <option value="CAO_CAI">Cào cái</option>
            <option value="CAO_RUA">Cào rùa (hũ)</option>
          </select>
        </label>

        <NumberField
          label={draft.mode === 'CAO_RUA' ? 'Mức cược / người' : 'Cược tối thiểu'}
          value={draft.minBet}
          onChange={(v) => set('minBet', v)}
          min={1}
          max={ruaCap}
          suffix="chip"
        />
        {ruaOverBalance && me && (
          <p className="text-xs font-semibold text-red-300">
            Mức cược vượt quá số dư chủ phòng ({formatChips(me.balance)} chip) — hãy giảm xuống.
          </p>
        )}
        <NumberField label="Cược tối đa" value={draft.maxBet} onChange={(v) => set('maxBet', v)} min={1} max={100000} suffix="chip" />
        <NumberField label="Thời gian cược" value={draft.bettingSeconds} onChange={(v) => set('bettingSeconds', v)} min={5} max={120} suffix="giây" />
        <NumberField label="Chip ban đầu" value={draft.startingBalance} onChange={(v) => set('startingBalance', v)} min={1} max={1000000} suffix="chip" />
        <NumberField label="Thưởng ba tiên" value={draft.baTienPayout} onChange={(v) => set('baTienPayout', v)} min={1} max={10} step={0.5} suffix="×" />
        <NumberField label="Thưởng cào (9)" value={draft.caoPayout} onChange={(v) => set('caoPayout', v)} min={1} max={10} step={0.5} suffix="×" />
        <NumberField label="Số người tối đa" value={draft.maxPlayers} onChange={(v) => set('maxPlayers', v)} min={2} max={16} />

        <label className="flex cursor-pointer items-center gap-2 rounded-[3px] border border-gold/25 bg-black/25 p-2.5 text-xs text-pearl/85">
          <input
            type="checkbox"
            checked={!!draft.partyMode}
            onChange={(e) => set('partyMode', e.target.checked)}
            className="h-4 w-4 accent-[#d9b25e]"
          />
          <span className="inline-flex items-center gap-1.5">
            <IconMask size={15} className="text-gold-light" />
            <span>
              <strong className="text-gold-light">Tiệc Thần Bài</strong> — luật phụ ngẫu nhiên mỗi ván
            </span>
          </span>
        </label>

        <p className="text-xs text-pearl/40">
          Đổi “chip ban đầu” và “số người tối đa” chỉ áp dụng cho người vào sau.
        </p>

        <div className="flex gap-2 pt-1">
          <Button className="flex-1" onClick={save} disabled={ruaOverBalance}>
            Lưu
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  );
}
