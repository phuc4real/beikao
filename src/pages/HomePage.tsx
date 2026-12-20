import { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { AppearancePanel } from '@/components/AppearancePanel';
import { BeikaoLogo } from '@/components/BeikaoLogo';
import { RoomBrowser } from '@/components/RoomBrowser';
import { useRoomDirectory } from '@/hooks/useRoomDirectory';
import { Stage } from '@/components/Stage';
import { WalletPanel } from '@/components/WalletPanel';
import { CreateRoomModal } from '@/components/home/CreateRoomModal';
import { JoinCodeModal } from '@/components/home/JoinCodeModal';
import { ProfileModal } from '@/components/home/ProfileModal';
import { RulesModal } from '@/components/home/RulesModal';
import { GoldText } from '@/components/ui';
import { useGame } from '@/app/store/store';
import type { RoomConfig } from '@/features/room/types';
import { usePrefs } from '@/utils/prefs';
import { playUiClick } from '@/utils/sound';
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
  const reducedMotion = usePrefersReducedMotion();
  const [webglFailed, setWebglFailed] = useState(false);

  const [name, setName] = useState(getStoredName);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [prefillCode, setPrefillCode] = useState('');

  const { rooms } = useRoomDirectory();
  const trimmedName = name.trim();
  const canEnter = trimmedName.length > 0;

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

  const handleCreateRoom = (opts: { roomName?: string; isPublic: boolean; pin?: string; config: Partial<RoomConfig> }) => {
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

      <main className="relative mx-auto flex min-h-dvh max-w-7xl flex-col justify-between px-4 py-4 sm:px-8 sm:py-6">
        {/* Top utility bar: Cashier wallet + Audio mute + Profile */}
        <header className="flex flex-wrap items-center justify-end gap-2.5">
          <WalletPanel />
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="pill h-10 rounded-[3px] px-3 text-xs font-bold uppercase tracking-wider text-pearl/90 transition hover:border-gold-light hover:text-gold-light"
              onClick={() => setSfxEnabled(!sfxEnabled)}
              title={sfxEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              aria-pressed={!sfxEnabled}
            >
              {sfxEnabled ? (bgmEnabled ? '🔊♪' : '🔊') : '🔇'}
            </button>
            <button
              type="button"
              className="pill h-10 rounded-[3px] px-3 text-xs font-bold uppercase tracking-wider text-gold-light transition hover:border-gold-light"
              onClick={() => openModal('profile')}
            >
              🏆 Hồ sơ
            </button>
          </div>
        </header>

        {/* Asymmetric Left Editorial Main Menu (leaves right side clear for the live 3D table) */}
        <div className="my-auto flex w-full max-w-sm flex-col gap-5 py-6">
          <div className="animate-fade-up space-y-2">
            <BeikaoLogo />
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-gold/80">
              Thượng Hải · Hồng Kông · 1930
            </p>
          </div>

          {/* Inline compact player badge + name input */}
          <div className="panel panel-gilt flex items-center gap-3 p-3">
            <Avatar name={trimmedName || 'Khách'} idx={0} />
            <label className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-gold/75">
                Danh xưng của bạn
              </span>
              <input
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                maxLength={20}
                placeholder="Nhập tên…"
                className="mt-0.5 w-full bg-transparent font-display text-base font-bold text-pearl placeholder:text-pearl/35 focus:outline-none"
              />
            </label>
          </div>

          {/* Vertical PC/Indie style game menu */}
          <nav className="flex flex-col gap-1.5" aria-label="Menu chính">
            <MenuItem
              primary
              label="🤖 Chơi ngay với Bot"
              sub="Vào thẳng bàn 3 Bot · chơi thử 1 mình"
              onClick={handleQuickBot}
            />
            <MenuItem
              label="Tạo sảnh riêng"
              sub="Làm Cái · chọn chế độ & mức cược"
              onClick={() => openModal('create')}
            />
            <MenuItem
              label="Tìm sảnh công khai"
              badge={
                <span className="inline-flex items-center gap-1.5 rounded-full border border-jade/45 bg-jade/15 px-2 py-0.5 text-[11px] font-bold text-jade">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-jade" />
                  {rooms.length} đang mở
                </span>
              }
              onClick={() => openModal('browse')}
            />
            <MenuItem label="Vào bằng mã phòng" onClick={() => openModal('join')} />
            <MenuItem label="Tủ đồ & Giao diện" onClick={() => openModal('looks')} />
            <MenuItem label="Luật chơi & Bảng điểm" onClick={() => openModal('rules')} />
          </nav>

          {!canEnter && (
            <p className="text-xs font-semibold text-gold-light/85">
              Nhập danh xưng ở trên trước khi tạo hoặc vào bàn.
            </p>
          )}
        </div>

        {/* Footer note */}
        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-pearl/40">
          <span>Chip ảo, giải trí lành mạnh. Cái chia bài công bằng theo provably-fair.</span>
          <GoldText className="font-display text-[11px] font-bold tracking-[0.2em]">BEIKAO · 三張</GoldText>
        </footer>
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

function MenuItem({
  label,
  sub,
  badge,
  primary = false,
  onClick,
}: {
  label: string;
  sub?: string;
  badge?: React.ReactNode;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[3px] border px-4 py-3 text-left transition-all duration-150 hover:translate-x-1 ${
        primary
          ? 'border-gold-light/80 bg-gradient-to-r from-[#d9b25e]/30 via-[#d9b25e]/15 to-transparent shadow-soft hover:from-[#d9b25e]/45'
          : 'border-gold/20 bg-black/35 hover:border-gold/65 hover:bg-gold/10'
      }`}
    >
      {/* Sliding gold accent bar on hover */}
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1 transition-all duration-150 ${
          primary ? 'bg-gold-light' : 'scale-y-0 bg-gold group-hover:scale-y-100'
        }`}
      />
      <div className="min-w-0 pl-1">
        <div className={`font-display text-base font-extrabold tracking-wide ${primary ? 'text-gold-light' : 'text-pearl group-hover:text-gold-light'}`}>
          {label}
        </div>
        {sub && <div className="mt-0.5 text-[11px] text-pearl/60">{sub}</div>}
      </div>
      {badge ?? (
        <span className="text-gold/60 transition-transform group-hover:translate-x-0.5 group-hover:text-gold-light">
          →
        </span>
      )}
    </button>
  );
}
