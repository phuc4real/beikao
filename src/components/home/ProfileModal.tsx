import { useEffect, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { Button, Coin, GoldText } from '@/components/ui';
import { peekIdentity } from '@/network/cf/auth';
import { fetchWallet, type Wallet } from '@/network/cf/profile';
import { formatChips } from '@/utils/money';

export function ProfileModal({
  open,
  displayName,
  onClose,
}: {
  open: boolean;
  displayName: string;
  onClose: () => void;
}) {
  const [wallet, setWallet] = useState<Wallet | null | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setWallet(undefined);
    void peekIdentity()
      .then((id) => (id ? fetchWallet(id) : null))
      .then((w) => {
        if (active) setWallet(w);
      });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const winRate =
    wallet && wallet.roundsPlayed > 0 ? Math.round((wallet.wins / wallet.roundsPlayed) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="panel panel-gilt w-full max-w-sm space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold">
            <GoldText>Hồ sơ & Thành tích</GoldText>
          </h2>
          <button type="button" className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="flex items-center gap-3 rounded-[3px] border border-gold/25 bg-black/25 p-3">
          <Avatar name={displayName || wallet?.name || 'Khách'} idx={0} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-base font-bold text-pearl">
              {displayName || wallet?.name || 'Khách VIP'}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-gold-light">
              <Coin small />
              <span>{wallet ? `${formatChips(wallet.balance)} chip` : 'Chưa có ví'}</span>
            </div>
          </div>
        </div>

        {wallet === undefined ? (
          <p className="py-4 text-center text-sm text-pearl/50">Đang tải hồ sơ…</p>
        ) : wallet === null ? (
          <p className="rounded-[3px] border border-gold/20 bg-black/20 p-3 text-center text-xs leading-relaxed text-pearl/70">
            Bạn chưa chơi ván nào — vào bàn đầu tiên để nhận <strong>1.000 chip</strong> khởi điểm và bắt đầu lưu thành tích!
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <StatCard label="Tổng số ván" value={formatChips(wallet.roundsPlayed)} />
            <StatCard label="Ván thắng" value={`${formatChips(wallet.wins)} (${winRate}%)`} />
            <div className="col-span-2 rounded-[3px] border border-gold/25 bg-black/25 p-3 text-center">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-pearl/55">Tổng lãi / lỗ</div>
              <div
                className={`mt-1 font-display text-2xl font-extrabold ${
                  wallet.totalNet > 0 ? 'text-jade' : wallet.totalNet < 0 ? 'text-red-300' : 'text-pearl'
                }`}
              >
                {wallet.totalNet > 0 ? '+' : ''}
                {formatChips(wallet.totalNet)} chip
              </div>
            </div>
          </div>
        )}

        <Button variant="ghost" className="w-full" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[3px] border border-gold/25 bg-black/25 p-3 text-center">
      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-pearl/55">{label}</div>
      <div className="mt-1 font-display text-lg font-extrabold text-gold-light">{value}</div>
    </div>
  );
}
