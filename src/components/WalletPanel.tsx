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

/**
 * Top-up YouTube video list (primary custom pick with start offset, followed by
 * verified embeddable fallbacks if a video is ever restricted by YouTube Error 150).
 */
const TOPUP_VIDEOS: ReadonlyArray<{ id: string; start?: number }> = [
  { id: 'KIvToUOc2Tc', start: 50 },
  { id: '2yJgwwDcgV8' }, // Nyan Cat! [Official]
  { id: 'J---aiyznGQ' }, // Keyboard Cat! - THE ORIGINAL!
];

/** Minimum real playback seconds required before crediting +2,000 top-up chips. */
const TOPUP_WATCH_SEC = 15;

type TopupPhase = 'waiting' | 'claiming' | 'done';

/**
 * Reusable YouTube-verified top-up modal (+2000 chips credited server-side in D1).
 * Requires 15s of active video playback (pauses if the video is paused or tab hidden)
 * before crediting chips. Used on HomePage (`WalletPanel`) and inline inside `GameTable`.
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
  const [videoIdx, setVideoIdx] = useState(0);
  const [allEmbedsFailed, setAllEmbedsFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [watchedMs, setWatchedMs] = useState(0);
  const [fallbackStarted, setFallbackStarted] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const claimedThisModal = useRef(false);
  const playingRef = useRef(false);
  const watchedMsRef = useRef(0);
  const lastYtTimeRef = useRef<number | null>(null);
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
      playingRef.current = false;
      watchedMsRef.current = 0;
      lastYtTimeRef.current = null;
      setTopupPhase('waiting');
      setVideoIdx(0);
      setAllEmbedsFailed(false);
      setIsPlaying(false);
      setWatchedMs(0);
      setFallbackStarted(false);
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

  // Accumulate real watched playback time (pauses when video is paused or tab hidden)
  useEffect(() => {
    if (!open) return;
    let lastTick = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(now - lastTick, 500);
      lastTick = now;

      if (claimedThisModal.current) return;

      const counting = allEmbedsFailed ? fallbackStarted : playingRef.current && !document.hidden;
      if (!counting) return;

      watchedMsRef.current = Math.min(TOPUP_WATCH_SEC * 1000, watchedMsRef.current + dt);
      setWatchedMs(watchedMsRef.current);

      if (watchedMsRef.current >= TOPUP_WATCH_SEC * 1000) {
        void triggerTopupCredit();
      }
    }, 200);

    return () => clearInterval(timer);
  }, [open, allEmbedsFailed, fallbackStarted, triggerTopupCredit]);

  useEffect(() => {
    if (!open || allEmbedsFailed) return;
    lastYtTimeRef.current = null;
    playingRef.current = false;
    setIsPlaying(false);

    const pingPlayer = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      try {
        win.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), 'https://www.youtube.com');
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'], id: 1, channel: 'widget' }),
          'https://www.youtube.com',
        );
        win.postMessage(
          JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id: 1, channel: 'widget' }),
          'https://www.youtube.com',
        );
      } catch {
        /* iframe not ready yet */
      }
    };

    const advanceFallback = () => {
      playingRef.current = false;
      setIsPlaying(false);
      setVideoIdx((prev) => {
        if (prev + 1 < TOPUP_VIDEOS.length) return prev + 1;
        setAllEmbedsFailed(true);
        return prev;
      });
    };

    const setPlayingState = (playing: boolean) => {
      if (playingRef.current !== playing) {
        playingRef.current = playing;
        setIsPlaying(playing);
      }
    };

    const onMessage = (ev: MessageEvent) => {
      if (!YT_ORIGINS.has(ev.origin) || claimedThisModal.current) return;
      let msg: {
        event?: string;
        info?: number | { playerState?: number; currentTime?: number; videoData?: { isPlayable?: boolean } };
      };
      try {
        msg = typeof ev.data === 'string' ? (JSON.parse(ev.data) as typeof msg) : (ev.data as typeof msg);
      } catch {
        return;
      }
      if (!msg) return;

      // Auto-fallback if YouTube blocks embedding (errors 100/101/150/153)
      if (msg.event === 'onError') {
        advanceFallback();
        return;
      }

      if (msg.event === 'onStateChange' && typeof msg.info === 'number') {
        setPlayingState(msg.info === 1);
        return;
      }

      if (msg.event === 'infoDelivery' && typeof msg.info === 'object' && msg.info !== null) {
        if (typeof msg.info.playerState === 'number') {
          setPlayingState(msg.info.playerState === 1);
        } else if (typeof msg.info.currentTime === 'number') {
          const prev = lastYtTimeRef.current;
          const ct = msg.info.currentTime;
          // Secondary signal: natural forward playback tick (not a timeline scrub jump)
          if (prev !== null && ct - prev > 0.05 && ct - prev < 1.8) {
            setPlayingState(true);
          }
          lastYtTimeRef.current = ct;
        }
      }
    };

    window.addEventListener('message', onMessage);
    const handshake = setInterval(() => {
      if (!claimedThisModal.current) pingPlayer();
    }, 500);

    return () => {
      window.removeEventListener('message', onMessage);
      clearInterval(handshake);
    };
  }, [open, videoIdx, allEmbedsFailed]);

  if (!open) return null;

  const video = TOPUP_VIDEOS[videoIdx] ?? TOPUP_VIDEOS[0]!;
  const startParam = video.start ? `&start=${video.start}` : '';
  const embedSrc = `https://www.youtube.com/embed/${video.id}?autoplay=1&enablejsapi=1&rel=0&playsinline=1${startParam}&origin=${encodeURIComponent(window.location.origin)}`;
  const primaryWatchUrl = TOPUP_VIDEOS[0]!.start
    ? `https://www.youtube.com/watch?v=${TOPUP_VIDEOS[0]!.id}&t=${TOPUP_VIDEOS[0]!.start}s`
    : `https://www.youtube.com/watch?v=${TOPUP_VIDEOS[0]!.id}`;

  const watchedSec = Math.min(TOPUP_WATCH_SEC, Math.floor(watchedMs / 1000));
  const remainingSec = Math.max(0, Math.ceil((TOPUP_WATCH_SEC * 1000 - watchedMs) / 1000));
  const progressPct = topupPhase === 'done' ? 100 : Math.min(100, (watchedMs / (TOPUP_WATCH_SEC * 1000)) * 100);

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
        <div className="aspect-video w-full overflow-hidden rounded-[3px] border border-gold/45 bg-black/80">
          {allEmbedsFailed ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center">
              <p className="text-sm text-pearl/85">
                Trình duyệt hoặc mạng hiện tại đang chặn trình phát YouTube nhúng.
              </p>
              <a
                href={primaryWatchUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setFallbackStarted(true)}
                className="btn-gold inline-flex items-center justify-center rounded-[3px] px-4 py-2 text-xs font-bold uppercase tracking-wider"
              >
                {fallbackStarted
                  ? `Đang xác nhận (${watchedSec}/${TOPUP_WATCH_SEC}s)…`
                  : `Mở YouTube & xem ${TOPUP_WATCH_SEC}s để nhận +2.000 chip`}
              </a>
            </div>
          ) : (
            <iframe
              key={video.id}
              ref={iframeRef}
              className="h-full w-full"
              src={embedSrc}
              title="Cổng nạp chip"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
        </div>

        {/* Sleek gold 15s watch progress bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gold/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#b88626] via-[#f2cf74] to-[#fff0b3] transition-[width] duration-200 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <p className="text-center text-sm text-pearl/75">
          {topupPhase === 'done' ? (
            <>
              ＋<GoldText className="font-bold">2.000</GoldText> chip đã vào ví 🎉 — giá nạp: {TOPUP_WATCH_SEC} giây âm nhạc.
            </>
          ) : topupPhase === 'claiming' ? (
            `Đã xem đủ ${TOPUP_WATCH_SEC}s — đang cộng +2.000 chip vào ví…`
          ) : isPlaying || fallbackStarted ? (
            <>
              ▶ Đang xem video — còn <GoldText className="font-bold">{remainingSec}s</GoldText> nữa sẽ nhận +2.000 chip…
            </>
          ) : watchedMs > 0 ? (
            `⏸ Video đang tạm dừng (${watchedSec}/${TOPUP_WATCH_SEC}s) — phát tiếp để nhận chip.`
          ) : (
            `▶ Hãy phát và xem video ít nhất ${TOPUP_WATCH_SEC} giây để xác nhận nạp +2.000 chip.`
          )}
        </p>
        <Button
          className="w-full"
          onClick={onClose}
          disabled={topupPhase !== 'done'}
          loading={topupPhase === 'claiming'}
        >
          {topupPhase === 'done'
            ? 'Nhận chip & đóng'
            : watchedMs > 0
              ? `Đang xem (${watchedSec}/${TOPUP_WATCH_SEC}s) — còn ${remainingSec}s…`
              : `Xem video ${TOPUP_WATCH_SEC}s để nhận chip…`}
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
