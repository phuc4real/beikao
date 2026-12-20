import { useEffect, useState } from 'react';
import { IconMask } from '@/components/Icons';
import { Button, GoldText } from '@/components/ui';
import { ROOM_PRESETS, type RoomPresetId } from '@/features/room/presets';
import type { RoomConfig } from '@/features/room/types';
import { playUiClick } from '@/utils/sound';

export function CreateRoomModal({
  open,
  onClose,
  onSubmit,
  canSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (opts: { roomName?: string; isPublic: boolean; pin?: string; config: Partial<RoomConfig> }) => void;
  canSubmit: boolean;
}) {
  const [roomName, setRoomName] = useState('');
  const [mode, setMode] = useState<RoomConfig['mode']>('CAO_CAI');
  const [presetId, setPresetId] = useState<RoomPresetId>('basic');
  const [partyMode, setPartyMode] = useState(false);
  const [pin, setPin] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activePreset = ROOM_PRESETS.find((p) => p.id === presetId) ?? ROOM_PRESETS[0]!;

  const handlePreset = (id: RoomPresetId) => {
    playUiClick();
    setPresetId(id);
    const p = ROOM_PRESETS.find((x) => x.id === id);
    if (p) setMode(p.config.mode);
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      roomName: roomName.trim() || undefined,
      isPublic,
      pin: /^\d{4}$/.test(pin) ? pin : undefined,
      config: { ...activePreset.config, mode, partyMode },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <form
        className="panel panel-gilt w-full max-w-md space-y-4 p-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold">
            <GoldText>Tạo sảnh riêng</GoldText>
          </h2>
          <button type="button" className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold/80">Tên sảnh (tùy chọn)</span>
          <input
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            maxLength={32}
            placeholder="Sảnh Thượng Hải VIP…"
            className="lq-input mt-1.5 w-full px-3.5 py-2"
            autoFocus
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold/80">Chế độ chơi</span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'CAO_CAI', title: 'Cào Cái', desc: 'Con đấu điểm với Cái, cược tự do' },
                { id: 'CAO_RUA', title: 'Cào Rùa', desc: 'Góp hũ đều, cao điểm nhất ăn trọn' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  playUiClick();
                  setMode(opt.id);
                }}
                aria-pressed={mode === opt.id}
                className={`rounded-[3px] border p-3 text-left transition ${
                  mode === opt.id
                    ? 'border-gold-light bg-gold/15 shadow-soft'
                    : 'border-gold/25 bg-black/25 hover:border-gold/55'
                }`}
              >
                <div className="font-display text-sm font-bold text-gold-light">{opt.title}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-pearl/65">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold/80">Preset luật nhanh</span>
          <div className="flex flex-wrap gap-1.5">
            {ROOM_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePreset(p.id)}
                className={`rounded-[3px] px-2.5 py-1.5 text-xs font-bold transition ${
                  presetId === p.id ? 'btn-gold' : 'btn-ghost'
                }`}
                title={p.desc}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-pearl/55">{activePreset.desc}</p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 rounded-[3px] border border-gold/25 bg-black/20 p-2.5 text-xs text-pearl/85">
          <input
            type="checkbox"
            checked={partyMode}
            onChange={(e) => setPartyMode(e.target.checked)}
            className="h-4 w-4 accent-[#d9b25e]"
          />
          <span className="inline-flex items-center gap-1.5">
            <IconMask size={15} className="text-gold-light" />
            <span>
              <strong className="text-gold-light">Tiệc Thần Bài</strong> — luật phụ ngẫu nhiên mỗi ván
            </span>
          </span>
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold/80">
            Mã PIN 4 số (để trống nếu không khóa)
          </span>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            inputMode="numeric"
            maxLength={4}
            placeholder="••••"
            className="lq-input mt-1.5 w-32 px-3 py-1.5 text-center font-mono tracking-[0.3em]"
          />
        </label>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-pearl/80">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="h-4 w-4 accent-[#d9b25e]"
          />
          Hiển thị trên danh sách sảnh công khai
        </label>

        {!canSubmit && (
          <p className="text-xs font-semibold text-red-300">Vui lòng nhập danh xưng trước khi tạo sảnh.</p>
        )}

        <div className="flex gap-2 pt-1">
          <Button type="submit" className="flex-1" disabled={!canSubmit}>
            Tạo sảnh & làm Cái
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
        </div>
      </form>
    </div>
  );
}
