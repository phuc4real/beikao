import { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { AppearancePanel } from '@/components/AppearancePanel';
import { BeikaoLogo } from '@/components/BeikaoLogo';
import {
  IconBot,
  IconCompass,
  IconCrown,
  IconKey,
  IconPalette,
  IconScroll,
  IconTrophy,
  IconVolumeMusic,
  IconVolumeOff,
  IconVolumeOn,
} from '@/components/Icons';
import { RoomBrowser } from '@/components/RoomBrowser';
import { Stage } from '@/components/Stage';
import { WalletPanel } from '@/components/WalletPanel';
import { CreateRoomModal } from '@/components/home/CreateRoomModal';
import { JoinCodeModal } from '@/components/home/JoinCodeModal';
import { ProfileModal } from '@/components/home/ProfileModal';
import { RulesModal } from '@/components/home/RulesModal';
import { GoldRule, GoldText } from '@/components/ui';
import { useGame } from '@/app/store/store';
import { useRoomDirectory } from '@/hooks/useRoomDirectory';
import type { RoomConfig } from '@/features/room/types';
import { usePrefs } from '@/utils/prefs';
import { playUiClick, setBgmScene } from '@/utils/sound';
import { getStoredName, setStoredName } from '@/utils/storage';

// Lazy-load the 3D live backdrop so the initial Home bundle stays lightweight.
const HomeBackdrop3D = lazy(() =>
  import('@/components/home/HomeBackdrop3D').then((m) => ({ default: m.HomeBackdrop3D })),
);

type ActiveModal = 'none' | 'create' | 'browse' | 'join' | 'looks' | 'rules' | 'profile';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

export function HomePage() {
  const navigate = useNavigate();
  const createRoom = useGame((s) => s.createRoom);
  const joinRoom = useGame((s) => s.joinRoom);

  const table3d = usePrefs((s) => s.table3d);
  const sfxEnabled = usePrefs((s) => s.sfxEnabled);
  const setSfxEnabled = usePrefs((s) => s.setSfxEnabled);
  const bgmEnabled = usePrefs((s) => s.bgmEnabled);
  const setBgmEnabled = usePrefs((s) => s.setBgmEnabled);
  const reducedMotion = usePrefersReducedMotion();
  const [webglFailed, setWebglFailed] = useState(false);

  const [name, setName] = useState(getStoredName);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [prefillCode, setPrefillCode] = useState('');

  const { rooms } = useRoomDirectory();
  const trimmedName = name.trim();
  const canEnter = trimmedName.length > 0;

  // Switch BGM smoothly to the 1930s Shanghai lounge menu playlist.
  useEffect(() => {
    setBgmScene('menu');
  }, []);

  // Prefill & open JoinCodeModal from share links (?room=BAC-XXXX).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('room');
    if (param) {
      setPrefillCode(param.toUpperCase());
      setModal('join');
    }
  }, []);

  useEffect(() => {
    if (modal === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal]);

  const handleNameChange = (val: string) => {
    setName(val);
    if (val.trim()) setStoredName(val);
  };

  const handleCreateRoom = (opts: {
    roomName?: string;
    isPublic: boolean;
    pin?: string;
    config: Partial<RoomConfig>;
  }) => {
    if (!canEnter) return;
    playUiClick();
    createRoom(trimmedName, opts);
    navigate('/room');
  };

  const handleJoinRoom = (code: string, asSpectator = false) => {
    if (!canEnter || !code.trim()) return;
    playUiClick();
    joinRoom(code, trimmedName, asSpectator);
    navigate('/room');
  };

  const handleQuickBot = () => {
    playUiClick();
    const finalName = trimmedName || 'Khách VIP';
    createRoom(finalName, {
      isPublic: false,
      initialBots: 3,
      roomName: 'Bàn luyện tập Bot',
    });
    navigate('/room');
  };

  const openModal = (m: ActiveModal) => {
    playUiClick();
    setModal(m);
  };

  const show3dBackdrop = table3d && !reducedMotion && !webglFailed;

  return (
    <>
      {show3dBackdrop ? (
        <Suspense fallback={<Stage motif="fret" />}>
          <HomeBackdrop3D onWebGLFallback={() => setWebglFailed(true)} />
        </Suspense>
      ) : (
        <Stage motif="fret" />
      )}

      <main className="relative flex min-h-dvh w-full flex-col lg:flex-row">
        {/* Top-Right VIP Cashier & Controls — anchored flush right, clear of the center sunburst window */}
        <header className="z-20 flex flex-wrap items-center justify-end gap-2 px-4 pt-4 lg:fixed lg:right-6 lg:top-5 lg:p-0">
          <WalletPanel />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className={`pill flex h-10 w-10 items-center justify-center rounded-[3px] transition hover:border-gold-light ${
                bgmEnabled ? 'text-gold-light' : 'text-pearl/40'
              }`}
              onClick={() => setBgmEnabled(!bgmEnabled)}
              title={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
              aria-label={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
              aria-pressed={bgmEnabled}
            >
              <IconVolumeMusic size={17} />
            </button>
            <button
              type="button"
              className={`pill flex h-10 w-10 items-center justify-center rounded-[3px] transition hover:border-gold-light ${
                sfxEnabled ? 'text-gold-light' : 'text-pearl/40'
              }`}
              onClick={() => setSfxEnabled(!sfxEnabled)}
              title={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
              aria-label={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
              aria-pressed={!sfxEnabled}
            >
              {sfxEnabled ? <IconVolumeOn size={17} /> : <IconVolumeOff size={17} />}
            </button>
            <button
              type="button"
              className="pill flex h-10 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold uppercase tracking-wider text-gold-light transition hover:border-gold-light"
              onClick={() => openModal('profile')}
            >
              <IconTrophy size={15} />
              <span>Hồ sơ</span>
            </button>
          </div>
        </header>

        {/* Left Architectural Lacquer Sidebar Rail */}
        <aside className="relative z-10 flex w-full flex-col justify-between border-gold/25 bg-gradient-to-b from-[#160507]/90 via-[#120405]/86 to-[#0d0203]/92 px-6 py-6 backdrop-blur-md lg:min-h-dvh lg:w-[400px] lg:shrink-0 lg:border-r lg:px-8 lg:py-8">
          {/* Subtle Art Deco double hairline on right border (desktop) */}
          <span
            aria-hidden
            className="pointer-events-none hidden lg:block lg:absolute lg:inset-y-4 lg:right-[4px] lg:w-px lg:bg-gold/15"
          />

          <div className="space-y-6">
            {/* Brand Lockup */}
            <div className="animate-fade-up space-y-2.5">
              <BeikaoLogo />
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.28em] text-gold/75">
                <span>◆</span>
                <span>Thượng Hải · Hồng Kông · 1930</span>
              </div>
              <GoldRule className="pt-1 opacity-75">❖</GoldRule>
            </div>

            {/* Compact VIP Player Pass */}
            <div className="group flex items-center gap-3 rounded-[3px] border border-gold/30 bg-black/40 px-3.5 py-2.5 transition focus-within:border-gold-light focus-within:bg-black/55">
              <Avatar name={trimmedName || 'Khách'} idx={0} />
              <label className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-gold/70">
                  Danh xưng của bạn
                </span>
                <input
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  maxLength={20}
                  placeholder="Nhập tên người chơi…"
                  className="mt-0.5 w-full bg-transparent font-display text-base font-bold text-pearl placeholder:text-pearl/35 focus:outline-none"
                />
              </label>
            </div>

            {/* Tier 1: Primary Play CTAs */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleQuickBot}
                className="btn-gold group flex w-full items-center justify-between gap-3 rounded-[3px] px-4 py-3.5 text-left transition-transform active:scale-[0.99]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[2px] bg-black/15 text-[#2a1704]">
                    <IconBot size={20} />
                  </span>
                  <div>
                    <div className="font-display text-sm font-black uppercase tracking-wider text-[#231303]">
                      Chơi ngay với Bot
                    </div>
                    <div className="text-[11px] font-semibold text-[#3a2208]/85">
                      Vào thẳng bàn 3 Bot · thử ngay 1 mình
                    </div>
                  </div>
                </div>
                <span className="text-base font-bold text-[#2a1704] transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </button>

              <button
                type="button"
                onClick={() => openModal('create')}
                className="btn-ghost group flex w-full items-center justify-between gap-3 rounded-[3px] px-4 py-3 text-left transition"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-gold/30 bg-gold/10 text-gold-light">
                    <IconCrown size={19} />
                  </span>
                  <div>
                    <div className="font-display text-sm font-extrabold uppercase tracking-wider text-gold-light">
                      Tạo sảnh riêng
                    </div>
                    <div className="text-[11px] text-pearl/60">
                      Làm Cái · chọn chế độ, luật & khóa PIN
                    </div>
                  </div>
                </div>
                <span className="text-gold/70 transition-transform group-hover:translate-x-0.5 group-hover:text-gold-light">
                  →
                </span>
              </button>
            </div>

            {/* Tier 2: Clean Editorial PC-Game Menu Links */}
            <nav className="divide-y divide-gold/15 border-y border-gold/20" aria-label="Menu phụ">
              <RailItem
                icon={<IconCompass size={17} />}
                label="Tìm sảnh công khai"
                badge={
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/45 bg-jade/15 px-2 py-0.5 text-[11px] font-bold text-jade">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-jade" />
                    {rooms.length} mở
                  </span>
                }
                onClick={() => openModal('browse')}
              />
              <RailItem
                icon={<IconKey size={17} />}
                label="Vào bằng mã phòng"
                onClick={() => openModal('join')}
              />
              <RailItem
                icon={<IconPalette size={17} />}
                label="Tủ đồ & Giao diện"
                onClick={() => openModal('looks')}
              />
              <RailItem
                icon={<IconScroll size={17} />}
                label="Luật chơi & Bảng điểm"
                onClick={() => openModal('rules')}
              />
            </nav>

            {!canEnter && (
              <p className="text-xs font-medium text-gold-light/80">
                Nhập danh xưng ở trên trước khi tạo hoặc tham gia sảnh cùng bạn bè.
              </p>
            )}
          </div>

          <footer className="mt-6 border-t border-gold/15 pt-3 text-[11px] leading-relaxed text-pearl/45">
            Chip ảo, giải trí lành mạnh. Cái chia bài công bằng theo provably-fair.
          </footer>
        </aside>

        {/* Right open stage showcase (lets the live 3D salon breathe cleanly) */}
        <div className="hidden flex-1 lg:block" aria-hidden />
      </main>

      {/* Modals */}
      <CreateRoomModal
        open={modal === 'create'}
        onClose={() => setModal('none')}
        onSubmit={handleCreateRoom}
        canSubmit={canEnter}
      />

      <JoinCodeModal
        open={modal === 'join'}
        initialCode={prefillCode}
        onClose={() => setModal('none')}
        onSubmit={handleJoinRoom}
        canSubmit={canEnter}
      />

      <RulesModal open={modal === 'rules'} onClose={() => setModal('none')} />

      <ProfileModal open={modal === 'profile'} displayName={trimmedName} onClose={() => setModal('none')} />

      {modal === 'looks' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setModal('none')}
        >
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="btn-ghost absolute right-3 top-3 z-10 h-8 w-8 rounded-[3px]"
              onClick={() => setModal('none')}
              aria-label="Đóng"
            >
              ✕
            </button>
            <AppearancePanel />
          </div>
        </div>
      )}

      {modal === 'browse' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setModal('none')}
        >
          <div
            className="panel panel-gilt w-full max-w-4xl space-y-4 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold">
                <GoldText>Sảnh công khai đang mở</GoldText>
              </h2>
              <button
                type="button"
                className="btn-ghost h-8 w-8 rounded-[3px]"
                onClick={() => setModal('none')}
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>
            <RoomBrowser
              onJoin={handleJoinRoom}
              canJoin={canEnter}
              onCreateRoom={() => setModal('create')}
              onQuickBot={handleQuickBot}
            />
          </div>
        </div>
      )}
    </>
  );
}

function RailItem({
  icon,
  label,
  badge,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full items-center justify-between gap-3 py-3 pl-2 pr-1 text-left transition-all hover:bg-gold/10 hover:pl-3.5"
    >
      <span
        aria-hidden
        className="absolute inset-y-2 left-0 w-0.5 scale-y-0 bg-gold-light transition-transform duration-150 group-hover:scale-y-100"
      />
      <span className="flex items-center gap-3">
        <span className="text-gold/75 transition-colors group-hover:text-gold-light">{icon}</span>
        <span className="font-display text-[15px] font-bold tracking-wide text-pearl/90 transition-colors group-hover:text-gold-light">
          {label}
        </span>
      </span>
      {badge ?? (
        <span className="text-xs text-gold/45 transition-transform group-hover:translate-x-0.5 group-hover:text-gold-light">
          →
        </span>
      )}
    </button>
  );
}
