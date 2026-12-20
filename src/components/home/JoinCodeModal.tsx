import { useEffect, useState } from 'react';
import { Button, GoldText } from '@/components/ui';

function extractRoomCode(raw: string): string {
  const match = raw.match(/[?&]room=([A-Za-z0-9-]+)/);
  if (match?.[1]) return match[1].toUpperCase();
  return raw.trim().toUpperCase();
}

export function JoinCodeModal({
  open,
  initialCode = '',
  onClose,
  onSubmit,
  canSubmit,
}: {
  open: boolean;
  initialCode?: string;
  onClose: () => void;
  onSubmit: (code: string, asSpectator: boolean) => void;
  canSubmit: boolean;
}) {
  const [code, setCode] = useState(initialCode);
  const [asSpectator, setAsSpectator] = useState(false);

  useEffect(() => {
    if (initialCode) setCode(extractRoomCode(initialCode));
  }, [initialCode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedCode = code.trim().toUpperCase();

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSubmit || !trimmedCode) return;
    onSubmit(trimmedCode, asSpectator);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <form
        className="panel panel-gilt w-full max-w-sm space-y-4 p-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold">
            <GoldText>Vào bằng mã phòng</GoldText>
          </h2>
          <button type="button" className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold/80">
            Mã phòng hoặc link mời
          </span>
          <input
            value={code}
            onChange={(e) => setCode(extractRoomCode(e.target.value))}
            placeholder="BAC-XXXX hoặc dán link mời…"
            className="lq-input mt-1.5 w-full px-3.5 py-2.5 font-mono uppercase tracking-widest"
            autoFocus
          />
        </label>

        <label className="flex cursor-pointer items-center gap-2 text-sm text-pearl/80">
          <input
            type="checkbox"
            checked={asSpectator}
            onChange={(e) => setAsSpectator(e.target.checked)}
            className="h-4 w-4 accent-[#d9b25e]"
          />
          Vào xem (không đặt cược)
        </label>

        {!canSubmit && (
          <p className="text-xs font-semibold text-red-300">Vui lòng nhập danh xưng trước khi vào phòng.</p>
        )}

        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={!canSubmit || !trimmedCode}>
            {asSpectator ? 'Vào xem' : 'Vào phòng'}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Huỷ
          </Button>
        </div>
      </form>
    </div>
  );
}
