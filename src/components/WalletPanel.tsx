import { useCallback, useEffect, useRef, useState } from 'react';
import { IconCheck, IconGift, IconPlus } from '@/components/Icons';
import { Button, Coin, GoldText, Panel } from '@/components/ui';
import { peekIdentity } from '@/network/cf/auth';
import { claimDailyGift, claimTopup, fetchWallet, type Wallet } from '@/network/cf/profile';
import { ANIM } from '@/config/animation';
import { formatChips } from '@/utils/money';
import { setBgmDucked } from '@/utils/sound';

/** Today (YYYY-MM-DD) in VN time — mirrors the server's gift-day boundary. */
function vnToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}

const YT_ORIGINS = new Set(['https://www.youtube.com', 'https://www.youtube-nocookie.com']);

type TopupPhase = 'waiting' | 'claiming' | 'done';

/**
 * Reusable YouTube-verified top-up modal (+2000 chips credited server-side in D1).
 * Used on HomePage (`WalletPanel`) and inline inside `GameTable` when out of chips
 * (paired with `SYNC_WALLET` so the live room seat updates immediately).
 */
export function TopupModal({
  open,
  onClose,
  onCredited,
}: {
  open: boolean;
  onClose: () => void;
  onCredited?: (newBalance: number) => void;
}) {
  const [topupPhase, setTopupPhase] = useState<TopupPhase>('waiting');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const claimedThisModal = useRef(false);
  const mountedRef = useRef(true);
  const onCreditedRef = useRef(onCredited);
  onCreditedRef.current = onCredited;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (open) {
      claimedThisModal.current = false;
      setTopupPhase('waiting');
    }
    setBgmDucked(open);
    return () => setBgmDucked(false);
  }, [open]);

  const triggerTopupCredit = useCallback(async () => {
    if (claimedThisModal.current) return;
    claimedThisModal.current = true;
    setTopupPhase('claiming');
    const b = await claimTopup();
    if (!mountedRef.current) return;
    if (b != null) {
      onCreditedRef.current?.(b);
      setTopupPhase('done');
    } else {
      claimedThisModal.current = false;
      setTopupPhase('waiting');
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const pingPlayer = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), 'https://www.youtube.com');
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' }),
          'https://www.youtube.com',
        );
      } catch {
        /* iframe not ready yet */
      }
    };

    const onMessage = (ev: MessageEvent) => {
      if (!YT_ORIGINS.has(ev.origin) || claimedThisModal.current) return;
      let msg: { event?: string; info?: number | { playerState?: number; currentTime?: number } };
      try {
        msg = typeof ev.data === 'string' ? (JSON.parse(ev.data) as typeof msg) : (ev.data as typeof msg);
      } catch {
        return;
      }
      if (!msg) return;
      const isPlaying =
        (msg.event === 'onStateChange' && msg.info === 1) ||
        (msg.event === 'infoDelivery' &&
          typeof msg.info === 'object' &&
          msg.info !== null &&
          (msg.info.playerState === 1 || (typeof msg.info.currentTime === 'number' && msg.info.currentTime > 0.25)));
      if (isPlaying) void triggerTopupCredit();
    };

    window.addEventListener('message', onMessage);
    const handshake = setInterval(() => {
      if (!claimedThisModal.current) pingPlayer();
    }, 500);

    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(handshake);
    };
  }, [open, triggerTopupCredit]);

  if (!open) return null;

  const embedSrc = `https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&enablejsapi=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div className="panel panel-gilt w-full max-w-lg space-y-3 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">
            <GoldText>Cổng nạp chip chính hãng</GoldText>
          </h2>
          <button className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>
        <div className="aspect-video w-full overflow-hidden rounded-[3px] border border-gold/45">
          <iframe
            ref={iframeRef}
            className="h-full w-full"
            src={embedSrc}
            title="Cổng nạp chip"
            allow="autoplay; encrypted-media"
            allowFullScreen
          />
        </div>
        <p className="text-center text-sm text-pearl/75">
          {topupPhase === 'done' ? (
            <>
              ＋<GoldText className="font-bold">2.000</GoldText> chip đã vào ví 🎉 — giá nạp: một bài hát.
            </>
          ) : topupPhase === 'claiming' ? (
            'Video đã chạy — đang cộng +2.000 chip vào ví…'
          ) : (
            '▶ Hãy phát video để xác nhận nạp +2.000 chip (chưa chạy video sẽ chưa được cộng).'
          )}
        </p>
        <Button
          className="w-full"
          onClick={onClose}
          disabled={topupPhase !== 'done'}
          loading={topupPhase === 'claiming'}
        >
          {topupPhase === 'done' ? 'Nhận chip & đóng' : 'Chờ video chạy để nhận chip…'}
        </Button>
      </div>
    </div>
  );
}

/**
 * Home wallet: durable balance + top-up + once-per-VN-day gift.
 */
export function WalletPanel() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [flash, setFlash] = useState<{ amount: number; at: number } | null>(null);
  const [showTopup, setShowTopup] = useState(false);
  const [giftBusy, setGiftBusy] = useState(false);

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    void peekIdentity()
      .then((id) => (id ? fetchWallet(id) : null))
      .then((w) => {
        if (mountedRef.current) setWallet(w);
      });
    return () => {
      mountedRef.current = false;
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, []);

  const credited = useCallback((balance: number, amount: number, extra?: Partial<Wallet>) => {
    setWallet((prev) => (prev ? { ...prev, ...extra, balance } : prev));
    setFlash({ amount, at: performance.now() });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null;
      setFlash(null);
    }, ANIM.balanceFlashMs);
  }, []);

  if (!wallet) return null; // no profile yet — chips arrive on the first join

  const giftClaimed = wallet.lastGiftAt === vnToday();
  const claimGift = async () => {
    if (giftBusy || giftClaimed) return;
    setGiftBusy(true);
    const b = await claimDailyGift();
    if (!mountedRef.current) return;
    setGiftBusy(false);
    const today = vnToday();
    if (b != null) credited(b, 1000, { lastGiftAt: today });
    else setWallet((prev) => (prev ? { ...prev, lastGiftAt: today } : prev));
  };

  return (
    <>
      <Panel gilt className="flex items-center gap-3 !p-2.5 !pl-3.5">
        <Coin />
        <div className="relative pr-1">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold/75">Ngân khố</div>
          <GoldText className="font-display text-lg font-extrabold leading-none">
            {formatChips(wallet.balance)}
          </GoldText>
          {flash && (
            <span key={flash.at} className="balance-flash up" aria-hidden>
              +{formatChips(flash.amount)}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <button
            className="btn-gold inline-flex items-center justify-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
            onClick={() => setShowTopup(true)}
          >
            <IconPlus size={12} />
            <span>Nạp chip</span>
          </button>
          <button
            className="btn-ghost inline-flex items-center justify-center gap-1 rounded-[3px] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-45"
            onClick={() => void claimGift()}
            disabled={giftClaimed || giftBusy}
          >
            {giftClaimed ? (
              <>
                <IconCheck size={12} />
                <span>Đã nhận hôm nay</span>
              </>
            ) : (
              <>
                <IconGift size={12} />
                <span>Quà +1.000</span>
              </>
            )}
          </button>
        </div>
      </Panel>

      <TopupModal
        open={showTopup}
        onClose={() => setShowTopup(false)}
        onCredited={(b) => credited(b, 2000)}
      />
    </>
  );
}
