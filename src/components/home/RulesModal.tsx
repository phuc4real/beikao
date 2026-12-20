import { useEffect } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { Button, GoldRule, GoldText } from '@/components/ui';
import type { Card } from '@/features/cao';

const SAMPLE_BA_TIEN: readonly Card[] = [
  { rank: 'J', suit: 'D' },
  { rank: 'Q', suit: 'H' },
  { rank: 'K', suit: 'S' },
];
const SAMPLE_CAO: readonly Card[] = [
  { rank: 'A', suit: 'D' },
  { rank: '8', suit: 'H' },
  { rank: 'K', suit: 'C' },
];
const SAMPLE_BU: readonly Card[] = [
  { rank: '4', suit: 'S' },
  { rank: '6', suit: 'C' },
  { rank: 'K', suit: 'H' },
];

function HandRow({ title, desc, cards }: { title: string; desc: string; cards: readonly Card[] }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-[3px] border border-gold/25 bg-black/25 p-3">
      <div className="space-y-0.5">
        <div className="font-display text-sm font-extrabold text-gold-light">{title}</div>
        <div className="text-xs text-pearl/70">{desc}</div>
      </div>
      <div className="flex shrink-0 -space-x-3">
        {cards.map((c, i) => (
          <div key={`${c.rank}-${c.suit}`} className="scale-90" style={{ transform: `rotate(${(i - 1) * 6}deg)` }}>
            <PlayingCard card={c} size="sm" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="panel panel-gilt max-h-[88dvh] w-full max-w-lg space-y-4 overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold">
            <GoldText>Luật chơi & Bảng điểm Bài Cào</GoldText>
          </h2>
          <button type="button" className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="space-y-2.5">
          <HandRow title="1. Ba Tiên (Thắng tuyệt đối)" desc="Cả 3 lá đều là J / Q / K — đè mọi điểm số." cards={SAMPLE_BA_TIEN} />
          <HandRow title="2. 9 nút — Cào (Điểm cao nhất)" desc="Tổng 3 lá lấy hàng đơn vị (A=1, 2–10, J/Q/K=10)." cards={SAMPLE_CAO} />
          <HandRow title="3. 0 nút — Bù (Điểm thấp nhất)" desc="Thấp hơn mọi hand 1 → 9 nút." cards={SAMPLE_BU} />
        </div>

        <div className="rounded-[3px] border border-gold/25 bg-black/25 p-3 text-xs leading-relaxed text-pearl/80">
          <div className="mb-1 font-bold uppercase tracking-wider text-gold">So chất khi bằng điểm</div>
          <span>
            Thứ tự chất: <strong className="text-red-300">♦ Rô</strong> &gt; <strong className="text-red-300">♥ Cơ</strong> &gt;{' '}
            <strong>♣ Chuồn</strong> &gt; <strong>♠ Bích</strong>. Lá mạnh nhất bộ bài là <strong className="text-gold-light">A♦</strong>.
          </span>
        </div>

        <GoldRule>❖</GoldRule>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-[3px] border border-gold/25 bg-black/25 p-3">
            <div className="font-display text-sm font-bold text-gold-light">Cào Cái</div>
            <p className="mt-1 text-xs leading-relaxed text-pearl/70">
              Mỗi tay con tự chọn mức cược và so điểm trực tiếp với Cái. Có thể bật thưởng ×2 Ba Tiên / Cào 9.
            </p>
          </div>
          <div className="rounded-[3px] border border-gold/25 bg-black/25 p-3">
            <div className="font-display text-sm font-bold text-gold-light">Cào Rùa (Hũ)</div>
            <p className="mt-1 text-xs leading-relaxed text-pearl/70">
              Cả bàn góp cùng một mức cược vào hũ chung. Người có bài mạnh nhất duy nhất ăn trọn hũ.
            </p>
          </div>
        </div>

        <Button className="w-full" onClick={onClose}>
          Đã hiểu
        </Button>
      </div>
    </div>
  );
}
