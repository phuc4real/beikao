import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { selectIsSpectator, selectMe, selectMyBet, selectMyFlippedMask, useGame } from '@/app/store/store';
import {
  IconArrowLeft,
  IconBolt,
  IconBot,
  IconCameraReset,
  IconCards2D,
  IconChair,
  IconCheck,
  IconCopy,
  IconCrown,
  IconCube3D,
  IconEye,
  IconHistory,
  IconMask,
  IconMinus,
  IconPalette,
  IconPlus,
  IconSettings,
  IconSlam,
  IconUsers,
  IconVolumeMusic,
  IconVolumeOff,
  IconVolumeOn,
} from '@/components/Icons';
import { Button, Coin, GoldText } from '@/components/ui';
import { Chat } from '@/components/Chat';
import { FairnessBadge } from '@/components/FairnessBadge';
import { ReactionBar, FloatingReactions } from '@/components/Reactions';
import { HistoryPanel } from '@/components/History';
import { AppearancePanel } from '@/components/AppearancePanel';
import { ResultOverlay } from '@/components/ResultOverlay';
import { PhaseSwap } from '@/components/PhaseSwap';
import { SettingsModal } from '@/components/SettingsModal';
import { TopupModal } from '@/components/WalletPanel';
import { Stage, type SalonDrama } from '@/components/Stage';
import { Seat, BetPot } from '@/components/table/Seat';
import { DeckShoe } from '@/components/table/DeckShoe';
import { BettingBar, CaiBar } from '@/components/table/BettingBar';
import { AnteControl } from '@/components/table/AnteControl';
import { MyHandBar } from '@/components/table/MyHandBar';
import { BeikaoEmblem } from '@/components/table/BeikaoEmblem';
import { seatOutcome } from '@/components/table/outcome';
import { seatAngles, seatXY } from '@/components/table/seatGeometry';
import { useLayoutMode } from '@/app/hooks';
import { ANIM } from '@/config/animation';
import { randomSeedHex } from '@/utils/crypto';
import { formatChips } from '@/utils/money';
import { usePrefs } from '@/utils/prefs';
import { playCardHover, playChatPop, playTableSlam } from '@/utils/sound';
import { evaluateHand } from '@/features/cao';
import { isCaoHand } from '@/components/handLabel';
import { useGameAudio } from '@/hooks/useGameAudio';
import { useTableHotkeys } from '@/hooks/useTableHotkeys';
import { MIN_PLAYERS, type PlayerView, type RoomState, type RoundModifier, type RoundView } from '@/features/room/types';

const PEEL_HINT_KEY = 'beikao.seenPeelHint';

const MODIFIER_BADGE: Partial<Record<RoundModifier, string>> = {
  DOUBLE_CAO: 'CÀO CHÍN ×2',
  DOUBLE_BA_TIEN: 'BA TIÊN ×2',
  TURBO_BET: 'SIÊU TỐC 8s',
  BLIND_BETS: 'VÁN KÍN — ẨN CƯỢC',
  SPEED_DEAL: 'LẬT NHANH 20s',
};

// Lazy-load the Three.js / React Three Fiber 3D salon so HomePage stays light.
const TableScene3D = lazy(() =>
  import('@/components/table3d/TableScene3D').then((m) => ({ default: m.TableScene3D })),
);

export function GameTable() {
  const navigate = useNavigate();
  const room = useGame((s) => s.room)!;
  const me = useGame(selectMe);
  const isHost = useGame((s) => s.isHost());
  const sendSeed = useGame((s) => s.sendSeed);
  const closeBetting = useGame((s) => s.closeBetting);
  const flipCard = useGame((s) => s.flipCard);
  const flipAll = useGame((s) => s.flipAll);
  const leave = useGame((s) => s.leave);
  const round = room.round;

  // Provably-fair: as a con, contribute entropy once the deck is committed each
  // round, so the final shuffle isn't controlled by the cái alone.
  const seededRound = useRef<number>(-1);
  const canSeed = !!round && room.status === 'BETTING' && !!round.deckCommitment && !!me && !me.isCai;
  useEffect(() => {
    if (canSeed && round && seededRound.current !== round.roundNumber) {
      seededRound.current = round.roundNumber;
      sendSeed(randomSeedHex());
    }
  }, [canSeed, round, sendSeed]);

  // Deadline failsafe: the scheduled server `tick` owns the betting clock, but
  // if the cron is missing or lagging, the cái's client fires the same
  // CLOSE_BETTING the "Chốt cược" button sends once the countdown runs out
  // (+grace for tick/clock skew). The server still validates everything, and a
  // round that already advanced makes this a harmless no-op.
  const endsAt = room.status === 'BETTING' ? (round?.endsAt ?? null) : null;
  useEffect(() => {
    if (!isHost || endsAt == null) return;
    const t = setTimeout(() => closeBetting(), Math.max(0, endsAt - Date.now()) + 1500);
    return () => clearTimeout(t);
  }, [isHost, endsAt, closeBetting]);

  const [drawer, setDrawer] = useState<'history' | 'looks' | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [showTopup, setShowTopup] = useState(false);
  const [slamBanner, setSlamBanner] = useState<{ id: number; name: string } | null>(null);
  const [slamCssShake, setSlamCssShake] = useState(false);
  const [slamFlashKey, setSlamFlashKey] = useState(0);
  const [slamCooldown, setSlamCooldown] = useState(0);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const lobby = room.status === 'LOBBY';
  const betting = room.status === 'BETTING';
  const dealing = room.status === 'DEALING';
  const reveal = room.status === 'REVEAL';
  const isRua = room.config.mode === 'CAO_RUA';

  // 3D Salon preference + automatic fallback if WebGL fails on an older device.
  const reactions = useGame((s) => s.reactions);
  const lastSlam = useGame((s) => s.lastSlam);
  const sendTableSlam = useGame((s) => s.sendTableSlam);
  const callouts = useGame((s) => s.callouts);
  const syncWallet = useGame((s) => s.syncWallet);
  const addBot = useGame((s) => s.addBot);
  const removeBot = useGame((s) => s.removeBot);
  const kickPlayer = useGame((s) => s.kickPlayer);
  const transferCai = useGame((s) => s.transferCai);
  const latencyMs = useGame((s) => s.latencyMs);
  const connStatus = useGame((s) => s.status);
  const cardBack = usePrefs((s) => s.cardBack);
  const table3dPref = usePrefs((s) => s.table3d);
  const setTable3d = usePrefs((s) => s.setTable3d);
  const sfxEnabled = usePrefs((s) => s.sfxEnabled);
  const setSfxEnabled = usePrefs((s) => s.setSfxEnabled);
  const bgmEnabled = usePrefs((s) => s.bgmEnabled);
  const setBgmEnabled = usePrefs((s) => s.setBgmEnabled);
  const autoReady = usePrefs((s) => s.autoReady);
  const readyPending = useGame((s) => s.pending.ready);
  const [webglFailed, setWebglFailed] = useState(false);
  const use3d = table3dPref && !webglFailed;
  const [resetCamToken, setResetCamToken] = useState(0);
  const [shakeEvent, setShakeEvent] = useState<{ id: number; intensity: number; isSlam?: boolean } | null>(null);
  const [slamEvent, setSlamEvent] = useState<{ id: number; playerId: string; name: string } | null>(null);
  const setReady = useGame((s) => s.setReady);
  const startRound = useGame((s) => s.startRound);
  const nextRound = useGame((s) => s.nextRound);

  // First-round peel hint (auto-hides permanently once player flips any card)
  const [seenPeelHint, setSeenPeelHint] = useState(() => {
    try {
      return localStorage.getItem(PEEL_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const markPeelHintSeen = () => {
    if (seenPeelHint) return;
    setSeenPeelHint(true);
    try {
      localStorage.setItem(PEEL_HINT_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  // Synced per-card flip mask from server (+ instant optimistic update).
  // All players flip during DEALING; server settles → REVEAL only once everyone finishes!
  const flippedMask = useGame(selectMyFlippedMask);
  // Short settle beat after status → REVEAL so the final player's 3rd card
  // finishes its 3D flip animation before ResultOverlay & balance flash land.
  const settleBeatMs = ANIM.flipMs + ANIM.settleBeatMs;

  // HUD balance: held at pre-settle value for that final flip beat so
  // BalanceFlash fires exactly ONCE with the round's delta, while the visible
  // number smoothly rolls via useRollingNumber.
  const settledBalance = useDisplayedBalance(me, room, settleBeatMs);
  const animatedBalance = useRollingNumber(settledBalance, ANIM.chipRollMs);
  // My stake, shown optimistically the instant I bet.
  const myBet = useGame(selectMyBet);

  // Wrap flips to dismiss the first-round hint and trigger micro-shake on big 3rd-card reveal
  const handleFlipCard = (index: 0 | 1 | 2) => {
    markPeelHintSeen();
    const nextCount = flippedMask.filter(Boolean).length + (flippedMask[index] ? 0 : 1);
    if (nextCount === 3 && round?.myCards && round.myCards.length === 3) {
      const h = evaluateHand(round.myCards);
      if (isCaoHand(h)) {
        setShakeEvent({ id: Date.now(), intensity: h.baTien ? 0.08 : 0.055 });
      }
    }
    flipCard(index);
  };
  const handleFlipAll = () => {
    markPeelHintSeen();
    if (round?.myCards && round.myCards.length === 3) {
      const h = evaluateHand(round.myCards);
      if (isCaoHand(h)) {
        setShakeEvent({ id: Date.now(), intensity: h.baTien ? 0.08 : 0.055 });
      }
    }
    flipAll();
  };

  const goHome = () => {
    leave();
    navigate('/', { replace: true });
  };

  // Lobby affordances: share link + start conditions (formula matches the authority's).
  const shareLink = `${window.location.origin}${window.location.pathname}?room=${room.id}`;
  const copyLink = () => {
    navigator.clipboard?.writeText(shareLink).catch(() => {});
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, ANIM.inviteCopiedMs);
  };
  const connected = room.players.filter((p) => p.connected);
  const cons = room.players.filter((p) => !p.isCai);
  const readyCons = connected.filter((p) => !p.isCai && p.ready).length;
  const readyRua = connected.filter((p) => p.ready || p.isCai);
  const caiSeat = room.players.find((p) => p.isCai);
  const bettorsCount = round
    ? cons.filter((p) => (p.id === me?.id ? (myBet ?? 0) : (round.bets[p.id] ?? 0)) > 0).length
    : 0;
  const ruaCaiCanAfford = !caiSeat || caiSeat.balance >= room.config.minBet;
  const ruaAffordableCount = readyRua.filter((p) => p.balance >= room.config.minBet).length;
  const canStart =
    room.config.mode === 'CAO_CAI'
      ? readyCons >= 1
      : ruaCaiCanAfford && ruaAffordableCount >= MIN_PLAYERS;
  const startBlockedReason =
    !isRua || canStart
      ? null
      : !ruaCaiCanAfford
        ? 'Chủ phòng không đủ chip — giảm mức cược'
        : readyRua.length < MIN_PLAYERS
          ? 'Chờ người chơi sẵn sàng…'
          : `Cần ≥${MIN_PLAYERS} người đủ ${formatChips(room.config.minBet)} chip`;
  const openSeats = room.config.maxPlayers - room.players.length;
  const botCount = room.players.filter((p) => p.isBot).length;
  const lowBalance = !!me && me.balance < room.config.minBet && (lobby || reveal);
  const modifierBadge = round?.modifier ? MODIFIER_BADGE[round.modifier] : undefined;

  // Auto-ready when enabled by a seated con in LOBBY (guarded per room version).
  const autoReadyVersionRef = useRef<number>(-1);
  useEffect(() => {
    if (
      autoReady &&
      lobby &&
      me &&
      !me.isCai &&
      !me.ready &&
      !readyPending &&
      autoReadyVersionRef.current !== room.version
    ) {
      autoReadyVersionRef.current = room.version;
      setReady(true);
    }
  }, [autoReady, lobby, me, readyPending, room.version, setReady]);

  useEffect(() => {
    if (slamCooldown <= 0) return;
    const t = setTimeout(() => setSlamCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [slamCooldown]);

  const triggerTableSlam = () => {
    if (slamCooldown > 0) return;
    sendTableSlam();
    setSlamCooldown(Math.ceil(ANIM.tableSlamCooldownMs / 1000));
  };

  // React to incoming Table Slam events (multi-layer sound + 3D shockwave/hop + punchy shake + cinema stamp).
  const prevSlamIdRef = useRef<string | null>(lastSlam?.id ?? null);
  useEffect(() => {
    if (!lastSlam || lastSlam.id === prevSlamIdRef.current) return;
    prevSlamIdRef.current = lastSlam.id;
    const evId = Date.now();
    playTableSlam();
    setShakeEvent({ id: evId, intensity: 0.22, isSlam: true });
    setSlamEvent({ id: evId, playerId: lastSlam.playerId, name: lastSlam.name });
    setSlamBanner({ id: evId, name: lastSlam.name });
    setSlamFlashKey(evId);
    setSlamCssShake(true);
    const t1 = setTimeout(() => setSlamCssShake(false), 620);
    const t2 = setTimeout(() => setSlamBanner(null), 1920);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [lastSlam]);

  // Play soft pop sound only when a brand-new quick callout arrives (not when an old one expires).
  const prevCalloutIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const nextIds = new Set(Object.values(callouts).map((c) => c.id));
    let hasNew = false;
    for (const id of nextIds) {
      if (!prevCalloutIdsRef.current.has(id)) {
        hasNew = true;
        break;
      }
    }
    if (hasNew) playChatPop();
    prevCalloutIdsRef.current = nextIds;
  }, [callouts]);

  // Opponents take the felt arc; I live in the bottom bar. Spectators watch
  // everyone from the arc. The felt shape + arc adapt to orientation: portrait
  // phones get a taller capsule (`tall`) so seats wrap down the sides.
  const { layout } = useLayoutMode();
  const opponents = room.players.filter((p) => p.id !== me?.id);
  const angles = seatAngles(opponents.length, layout);

  // Full-room theatrical VFX (golden vertical beams / crimson speed-lines)
  // triggered once ALL players finish flipping and the round settles (REVEAL).
  const drama = useRevealDrama(room, me);

  // Unified game SFX observer (both 3D and 2D modes).
  useGameAudio(room, me, reactions, settleBeatMs);

  // Desktop hotkeys (1/2/3 flip, Space flipAll/ready/start/next, R reset cam).
  useTableHotkeys({
    enabled: true,
    blocked: showSettings || showTopup || showManage,
    status: room.status,
    isHost,
    canStart,
    hasMe: !!me,
    myReady: !!me?.ready,
    flippedMask,
    use3d,
    onFlipCard: handleFlipCard,
    onFlipAll: handleFlipAll,
    onStartRound: startRound,
    onNextRound: nextRound,
    onToggleReady: setReady,
    onResetCam: () => setResetCamToken((n) => n + 1),
    onSlamTable: triggerTableSlam,
  });

  const showPeelHint =
    !seenPeelHint && dealing && !!round?.myCards && !flippedMask[0] && !flippedMask[1] && !flippedMask[2];

  return (
    <>
      {use3d ? (
        <Suspense fallback={<Stage variant="salon" motif="cloud" drama={drama} />}>
          <TableScene3D
            room={room}
            me={me}
            myBet={myBet}
            cardBack={cardBack}
            drama={drama}
            canStart={canStart}
            readyCons={readyCons}
            connectedCount={connected.length}
            flippedMask={flippedMask}
            onFlipCard={handleFlipCard}
            onCardHover={() => playCardHover()}
            resetCamToken={resetCamToken}
            shakeEvent={shakeEvent}
            slamEvent={slamEvent}
            callouts={callouts}
            onWebGLFallback={() => setWebglFailed(true)}
          />
        </Suspense>
      ) : (
        <Stage variant="salon" motif="cloud" drama={drama} />
      )}
      {slamFlashKey > 0 && slamCssShake && <div key={slamFlashKey} className="slam-impact-flash" aria-hidden />}
      <main className={`flex min-h-dvh flex-col ${use3d ? 'pointer-events-none' : ''} ${slamCssShake ? 'slam-screen-shake' : ''}`}>
      {/* HUD — wraps on very narrow phones (flex-wrap) and goes single-row from
          the `tab` breakpoint up; the centre room-info panel shrinks/truncates
          so it never pushes the balance off-screen. */}
      <header className="px-safe pointer-events-auto z-10 flex flex-wrap items-center justify-between gap-1 px-2 pt-2 tab:grid tab:grid-cols-[1fr_auto_1fr] tab:items-center tab:gap-2 tab:px-4 tab:pt-3">
        <Button variant="ghost" className="inline-flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs tab:justify-self-start" onClick={goHome}>
          <IconArrowLeft size={14} />
          <span>{lobby ? 'Rời phòng' : 'Rời bàn'}</span>
        </Button>
        <div className="panel panel-gilt flex min-w-0 max-w-[60vw] flex-col items-center px-4 py-1.5 leading-tight tab:max-w-none tab:justify-self-center tab:px-6">
          {lobby || !round ? (
            <>
              <span className="flex items-center gap-2">
                <GoldText className="font-display text-base font-extrabold uppercase tracking-wider">
                  Phòng {room.id}
                </GoldText>
                <button
                  className="btn-ghost inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                  onClick={copyLink}
                  title="Sao chép link mời"
                >
                  {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                  <span>{copied ? 'Đã chép' : 'Link'}</span>
                </button>
              </span>
              <span className="inline-flex max-w-full items-center gap-1.5 truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-gold/75">
                <span>
                  {room.config.mode === 'CAO_CAI' ? 'Cào cái' : 'Cào rùa'} ◆ {connected.length}/{room.config.maxPlayers}{' '}
                  người
                </span>
                {room.spectators.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    ◆ <IconEye size={11} /> {room.spectators.length} xem
                  </span>
                )}
              </span>
            </>
          ) : (
            <>
              <GoldText className="font-display text-base font-extrabold uppercase tracking-wider">
                {room.id} · Ván {round.roundNumber}
              </GoldText>
              <span className="inline-flex max-w-full items-center gap-1 truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-gold/75">
                <IconCrown size={11} className="text-gold" />
                <span>Cái: {caiSeat?.name ?? ''} ◆</span>
                {isRua ? (
                  <span>Cược {formatChips(room.config.minBet)}/người</span>
                ) : (
                  <span>
                    Cược {formatChips(room.config.minBet)}–{formatChips(room.config.maxBet)}
                  </span>
                )}
              </span>
            </>
          )}
        </div>
        {me ? (
          <div className="panel panel-gilt relative flex items-center gap-2 px-3.5 py-2 tab:justify-self-end">
            <Coin small />
            <GoldText className="font-display text-base font-extrabold tracking-wide">
              {formatChips(animatedBalance)}
            </GoldText>
            <BalanceFlash balance={settledBalance} />
          </div>
        ) : (
          <span className="pill inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gold-light tab:justify-self-end">
            <IconEye size={14} />
            <span>Đang xem</span>
          </span>
        )}
      </header>

      <div className="pointer-events-none z-10 mt-2 flex flex-wrap items-center justify-center gap-2 px-2">
        {modifierBadge && (
          <span className="pill pointer-events-auto inline-flex items-center gap-1.5 rounded-[3px] border-gold-light/70 bg-gold/20 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-gold-light">
            <IconMask size={13} />
            <span>{modifierBadge}</span>
          </span>
        )}
        {round && (
          <div className="pointer-events-auto">
            <FairnessBadge round={round} />
          </div>
        )}
        {use3d && (
          <button
            className="pill pointer-events-auto inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-light transition hover:border-gold-light"
            onClick={() => setResetCamToken((n) => n + 1)}
            title="Giữ chuột phải kéo để xoay góc nhìn · Nhấp để đưa về mặc định"
          >
            <IconCameraReset size={13} />
            <span>
              Góc nhìn <span className="hidden font-normal normal-case tracking-normal text-pearl/60 tab:inline">· Chuột phải xoay</span>
            </span>
          </button>
        )}
        <button
          className={`pill pointer-events-auto inline-flex items-center justify-center rounded-[3px] px-2.5 py-1 transition hover:border-gold-light ${
            bgmEnabled ? 'text-gold-light' : 'text-pearl/40'
          }`}
          onClick={() => setBgmEnabled(!bgmEnabled)}
          title={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
          aria-label={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
          aria-pressed={bgmEnabled}
        >
          <IconVolumeMusic size={15} />
        </button>
        <button
          className={`pill pointer-events-auto inline-flex items-center justify-center rounded-[3px] px-2.5 py-1 transition hover:border-gold-light ${
            sfxEnabled ? 'text-gold-light' : 'text-pearl/40'
          }`}
          onClick={() => setSfxEnabled(!sfxEnabled)}
          title={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
          aria-label={sfxEnabled ? 'Tắt hiệu ứng âm thanh' : 'Bật hiệu ứng âm thanh'}
          aria-pressed={!sfxEnabled}
        >
          {sfxEnabled ? <IconVolumeOn size={15} /> : <IconVolumeOff size={15} />}
        </button>
        <LatencyBadge status={connStatus} latencyMs={latencyMs} />
        {!webglFailed && (
          <button
            className="pill pointer-events-auto inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-pearl/90 transition hover:border-gold-light hover:text-gold-light"
            onClick={() => setTable3d(!use3d)}
            title="Chuyển đổi giữa sảnh 3D và bàn 2D nhẹ"
          >
            {use3d ? <IconCube3D size={14} /> : <IconCards2D size={14} />}
            <span>{use3d ? '3D' : '2D'}</span>
          </button>
        )}
        {use3d && (
          <div className="pointer-events-auto">
            <SeatSwap compact />
          </div>
        )}
      </div>

      {/* Top-center 3D status dock: flip controls, hand readout & reveal actions
          live ABOVE the felt so the 3D hand + tuxedo sleeve stay 100% clear. */}
      {use3d && round && (dealing || reveal) && (
        <div className="pointer-events-none z-10 mt-1.5 flex flex-col items-center gap-1.5 px-3">
          <div className="pointer-events-auto flex justify-center">
            <MyHandBar
              round={round}
              status={room.status}
              mode3d
              flippedMask={flippedMask}
              onFlipCard={handleFlipCard}
              onFlipAll={handleFlipAll}
            />
          </div>
          {showPeelHint && (
            <div className="pill animate-fade-up rounded-full px-3 py-1 text-[11px] font-semibold text-gold-light/90">
              Mẹo: Kéo bài hoặc nhấn phím 1 · 2 · 3 để nặn bài
            </div>
          )}
          {reveal && isHost && (
            <div className="pointer-events-auto flex w-full max-w-sm justify-center">
              <RevealControls canStart={canStart} blockedReason={startBlockedReason} />
            </div>
          )}
        </div>
      )}

      {/* Portrait phones with a crowded arc play better sideways (2D mode only). */}
      {!use3d && layout === 'tall' && opponents.length > 3 && <LandscapeHint />}

      {/* In 3D mode, keep the center viewport transparent to pointer events so
          dragging rotates the 3D camera and clicking/dragging cards peels them. */}
      {use3d ? (
        <div className="pointer-events-none relative flex flex-1 items-center justify-center">
          {dealing && round && <ClosedBanner roundNumber={round.roundNumber} />}
        </div>
      ) : (
      /* The 2.5D Art Deco Salon Table (2D fallback mode) */
      <div className="felt-wrap">
        <div className="felt">
          <div className="felt-skirt" aria-hidden />
          <div className="felt-rim" aria-hidden />
          <div className="felt-inner">
            {/* Crisp painted salon table markings: inner court lines + 3-card
                perspective slots along the player edge (inspired by The Poker Saint) */}
            <div className="felt-markings" aria-hidden>
              <div className="felt-card-grid">
                <span className="felt-grid-slot" />
                <span className="felt-grid-slot" />
                <span className="felt-grid-slot" />
              </div>
            </div>
            <div className="felt-emblem">
              <BeikaoEmblem />
            </div>
            {lobby || !round ? (
              // Waiting room: the felt centre carries the room code + readiness.
              <div key="lobby" className="felt-banner animate-fade-up">
                <GoldText className="felt-banner-code">{room.id}</GoldText>
                <div className={`felt-banner-status ${canStart ? '' : 'waiting'}`}>
                  {canStart ? 'Sẵn sàng để chia bài' : 'Chờ người chơi…'}
                </div>
                <div className="felt-banner-count">
                  {readyCons}/{Math.max(0, connected.length - 1)} con sẵn sàng
                </div>
                {isRua && (
                  <div className="felt-banner-count">Cược {formatChips(room.config.minBet)}/người</div>
                )}
              </div>
            ) : (
              <>
                <div className="felt-center-cluster">
                  <DeckShoe
                    phase={betting ? 'BETTING' : dealing ? 'DEALING' : 'REVEAL'}
                    roundNumber={round.roundNumber}
                    playerCount={room.players.length}
                  />
                  {/* Only Cào rùa has a shared pot; in Cào cái every stake sits
                      at its bettor's seat (the cái banks each con separately). */}
                  {isRua && <Pot round={round} />}
                </div>
                {betting && (
                  <div className="felt-substatus">
                    {bettorsCount}/{cons.length} con đã cược
                  </div>
                )}
                {dealing && round.flipped && (
                  <div className="felt-substatus">
                    Đã lật bài:{' '}
                    {Object.values(round.flipped).filter((m) => m[0] && m[1] && m[2]).length}/
                    {Object.keys(round.flipped).length} người
                  </div>
                )}
                {dealing && <ClosedBanner roundNumber={round.roundNumber} />}
              </>
            )}
          </div>
          {opponents.map((p, i) => {
            const { x, y } = seatXY(angles[i]!, layout);
            return (
              <Seat
                key={p.id}
                player={p}
                status={room.status}
                round={round ?? undefined}
                seatIndex={room.players.findIndex((q) => q.id === p.id)}
                seatCount={room.players.length}
                x={x}
                y={y}
                callout={callouts[p.id]}
              />
            );
          })}
          {/* My own stake "sits" with me as a plaque tower at the bottom edge of the felt. */}
          {round && me && (myBet ?? 0) > 0 && (
            <div className="my-pot">
              <BetPot
                amount={myBet!}
                colorIdx={Math.max(0, room.players.findIndex((p) => p.id === me.id))}
                big
              />
            </div>
          )}
        </div>
      </div>
      )}

      {/* Bottom: lobby controls, betting controls, or my hand — crossfades
          (PhaseSwap) on status changes while the table above stays put.
          In 3D mode keep the outer wrapper pointer-events-none so the empty
          space around compact controls never blocks clicking/dragging 3D cards. */}
      <div
        className={`${use3d ? 'pointer-events-none' : ''} z-10 flex flex-col items-center gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
      >
        <PhaseSwap token={dealing || reveal ? 'PLAY' : room.status} className="w-full">
          {lowBalance && (
            <div className="panel panel-gilt pointer-events-auto flex items-center justify-center gap-3 px-4 py-2 text-xs text-red-200">
              <span>Bạn không đủ chip cho mức cược tối thiểu ({formatChips(room.config.minBet)}).</span>
              <Button className="inline-flex items-center gap-1 px-3 py-1 text-xs" onClick={() => setShowTopup(true)}>
                <IconPlus size={12} />
                <span>Nạp chip</span>
              </Button>
            </div>
          )}

          {lobby && isHost && (
            <div className="pointer-events-auto flex max-w-[min(92vw,600px)] flex-wrap items-center justify-center gap-1.5">
              {openSeats > 0 && (
                <button className="invite-pill pointer-events-auto" onClick={copyLink}>
                  {copied ? 'Đã sao chép link mời ✓' : `＋ ${openSeats} chỗ trống — mời bạn bè`}
                </button>
              )}
              <button
                type="button"
                className="pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold text-gold-light transition hover:border-gold-light disabled:opacity-45"
                onClick={addBot}
                disabled={botCount >= 3 || openSeats <= 0}
              >
                <IconBot size={13} />
                <span>Thêm Bot ({botCount}/3)</span>
              </button>
              {botCount > 0 && (
                <button
                  type="button"
                  className="pill inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold text-pearl/80 transition hover:border-red-300/70 hover:text-red-200"
                  onClick={() => removeBot()}
                >
                  <IconMinus size={12} />
                  <span>Bỏ Bot</span>
                </button>
              )}
              {(opponents.length > 0 || room.spectators.length > 0) && (
                <button
                  type="button"
                  className="pill inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold text-pearl/85 transition hover:border-gold-light hover:text-gold-light"
                  onClick={() => setShowManage(true)}
                >
                  <IconUsers size={13} />
                  <span>Quản lý bàn</span>
                </button>
              )}
            </div>
          )}
          {lobby && !isHost && openSeats > 0 && (
            <button className="invite-pill pointer-events-auto" onClick={copyLink}>
              {copied ? 'Đã sao chép link mời ✓' : `＋ ${openSeats} chỗ trống — mời bạn bè`}
            </button>
          )}

          {/* Cào rùa: the cái sets the shared ante right at the table (no settings drawer). */}
          {isRua && isHost && (lobby || !round || reveal) && (
            <div className="pointer-events-auto">
              <AnteControl />
            </div>
          )}

          {lobby || !round ? (
            <div className="pointer-events-auto flex w-full justify-center">
              <LobbyControls canStart={canStart} blockedReason={startBlockedReason} hideSeatSwap={use3d} />
            </div>
          ) : betting ? (
            me ? (
              // Cào rùa cons get the info bar too: their ante is auto-placed at
              // round start (the authority rejects PLACE_BET in this mode).
              <div className="pointer-events-auto flex w-full justify-center">
                {me.isCai || isRua ? <CaiBar /> : <BettingBar />}
              </div>
            ) : null
          ) : !use3d ? (
            <div className="pointer-events-auto flex justify-center">
              <MyHandBar
                round={round}
                status={room.status}
                flippedMask={flippedMask}
                onFlipCard={handleFlipCard}
                onFlipAll={handleFlipAll}
              />
            </div>
          ) : null}

          {!use3d && reveal && isHost && (
            <div className="pointer-events-auto flex w-full justify-center">
              <RevealControls canStart={canStart} blockedReason={startBlockedReason} />
            </div>
          )}
          {!use3d && reveal && !isHost && (
            <div className="pointer-events-auto">
              <SeatSwap />
            </div>
          )}
        </PhaseSwap>
      </div>

      {/* Always-visible chat docked at the bottom-left corner */}
      <div className="px-safe pointer-events-none fixed bottom-2 left-2 z-20 tab:bottom-3 tab:left-3">
        <Chat className="pointer-events-auto h-36 w-52 max-w-[calc(100vw-8.5rem)] tab:h-48 tab:w-60" />
      </div>

      {/* Drawers: history + appearance + host settings dock bottom-right */}
      <div className="px-safe pointer-events-none fixed inset-x-2 bottom-2 z-30 flex flex-col items-end gap-2 tab:inset-x-auto tab:bottom-3 tab:right-3">
        {drawer === 'history' && (
          <div className="pointer-events-auto max-h-drawer w-full max-w-[calc(100vw-1rem)] overflow-y-auto tab:w-80">
            <HistoryPanel />
          </div>
        )}
        {drawer === 'looks' && (
          <div className="pointer-events-auto">
            <AppearancePanel />
          </div>
        )}
        <div className="pointer-events-auto flex items-end gap-2">
          <button
            type="button"
            onClick={triggerTableSlam}
            disabled={slamCooldown > 0}
            title={slamCooldown > 0 ? `Đập bàn (${slamCooldown}s)` : 'Đập bàn! (Phím F)'}
            aria-label="Đập bàn"
            className="btn-ghost relative flex h-11 w-11 items-center justify-center rounded-[3px] text-gold-light shadow-soft transition hover:border-gold-light hover:bg-gold/15 active:scale-90 disabled:opacity-50"
          >
            <IconSlam size={19} />
            {slamCooldown > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[10px] font-extrabold text-lacquer">
                {slamCooldown}
              </span>
            )}
          </button>
          <ReactionBar compact />
          {isHost && lobby && (
            <DrawerToggle
              icon={<IconSettings size={19} />}
              title="Cài đặt phòng"
              active={showSettings}
              onClick={() => setShowSettings((s) => !s)}
            />
          )}
          <DrawerToggle
            icon={<IconHistory size={19} />}
            title="Lịch sử ván"
            active={drawer === 'history'}
            onClick={() => setDrawer((d) => (d === 'history' ? null : 'history'))}
          />
          <DrawerToggle
            icon={<IconPalette size={19} />}
            title="Giao diện & Âm thanh"
            active={drawer === 'looks'}
            onClick={() => setDrawer((d) => (d === 'looks' ? null : 'looks'))}
          />
        </div>
      </div>

      {showSettings && isHost && lobby && (
        <SettingsModal config={room.config} onClose={() => setShowSettings(false)} />
      )}

      {showManage && isHost && lobby && (
        <ManageTableModal
          players={room.players}
          spectators={room.spectators}
          myId={me?.id}
          onClose={() => setShowManage(false)}
          onKick={(id, isBot) => (isBot ? removeBot(id) : kickPlayer(id))}
          onTransferCai={(id) => {
            transferCai(id);
            setShowManage(false);
          }}
        />
      )}

      <TopupModal
        open={showTopup}
        onClose={() => setShowTopup(false)}
        onCredited={() => syncWallet()}
      />

      {slamBanner && (
        <div key={slamBanner.id} className="pointer-events-none fixed inset-x-0 top-[7.25rem] z-40 flex items-center justify-center">
          <div className="slam-banner-ring" aria-hidden />
          <div className="slam-banner-card">
            <IconSlam size={22} className="shrink-0 text-gold-light drop-shadow" />
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-gold/80">
                Rung Chuyển Bàn Bài
              </span>
              <span className="mt-0.5 font-display text-base font-black uppercase tracking-wider text-gold-light">
                {slamBanner.name} đập bàn!
              </span>
            </div>
          </div>
        </div>
      )}

      {reveal && round && <ResultOverlay round={round} ready settleDelayMs={settleBeatMs} />}

      <FloatingReactions />
      </main>
    </>
  );
}

/**
 * Dismissible "rotate for a better view" nudge, shown on portrait phones when
 * the seat arc is crowded. Dismissal lives for the session only (useState) —
 * presentation-only, never persisted to game state.
 */
function LandscapeHint() {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <div className="z-10 mt-1 flex justify-center px-3">
      <button
        className="pill flex items-center gap-2 rounded-full px-3 py-1.5 text-fluid-xs text-gold-light"
        onClick={() => setDismissed(true)}
        title="Ẩn gợi ý"
      >
        ↻ Xoay ngang để chơi tốt hơn
        <span className="text-pearl/50">✕</span>
      </button>
    </div>
  );
}

/** Lobby bottom bar: con ready-toggle / host start / spectator notice. */
function LobbyControls({
  canStart,
  blockedReason,
  hideSeatSwap = false,
}: {
  canStart: boolean;
  blockedReason?: string | null;
  hideSeatSwap?: boolean;
}) {
  const me = useGame(selectMe);
  const isHost = useGame((s) => s.isHost());
  const isSpectator = useGame(selectIsSpectator);
  const setReady = useGame((s) => s.setReady);
  const startRound = useGame((s) => s.startRound);
  const readyPending = useGame((s) => s.pending.ready);
  const startPending = useGame((s) => s.pending.start);
  const autoReady = usePrefs((s) => s.autoReady);
  const setAutoReady = usePrefs((s) => s.setAutoReady);

  if (isSpectator || !me) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div className="pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-center text-sm text-gold-light">
          <IconEye size={15} />
          <span>Bạn đang xem — không tham gia chơi</span>
        </div>
        {!hideSeatSwap && <SeatSwap />}
      </div>
    );
  }
  return (
    <div className="bet-bar panel panel-gilt w-fit min-w-[280px] max-w-[min(92vw,440px)] justify-center">
      {isHost ? (
        <Button className="w-full whitespace-nowrap px-8 py-2.5" onClick={startRound} disabled={!canStart} loading={startPending}>
          {canStart ? 'Chia bài' : blockedReason ?? 'Chờ người chơi sẵn sàng…'}
        </Button>
      ) : (
        <>
          <Button
            variant={me.ready ? 'ghost' : 'secondary'}
            className="flex-1 whitespace-nowrap px-6 py-2.5"
            loading={readyPending}
            onClick={() => setReady(!me.ready)}
          >
            {me.ready ? 'Huỷ sẵn sàng' : 'Sẵn sàng'}
          </Button>
          <label className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap px-2 text-xs text-pearl/80">
            <input
              type="checkbox"
              checked={autoReady}
              onChange={(e) => setAutoReady(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#d9b25e]"
            />
            <IconBolt size={13} className="text-gold-light" />
            <span>Tự sẵn sàng</span>
          </label>
          {!hideSeatSwap && <SeatSwap />}
        </>
      )}
    </div>
  );
}

/**
 * Between rounds (LOBBY/REVEAL — the authority rejects mid-BETTING switches):
 * a seated con can step back to watch-only, a spectator can take a free seat.
 * The cái can never leave the seat; renders nothing when no switch applies.
 */
function SeatSwap({ compact = false }: { compact?: boolean }) {
  const room = useGame((s) => s.room);
  const me = useGame(selectMe);
  const isSpectator = useGame(selectIsSpectator);
  const becomeSpectator = useGame((s) => s.becomeSpectator);
  const becomePlayer = useGame((s) => s.becomePlayer);
  const pending = useGame((s) => s.pending.seatswap);

  if (!room || room.status === 'BETTING' || room.status === 'DEALING') return null;
  if (me && !me.isCai) {
    return compact ? (
      <button
        type="button"
        className="pill inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-pearl/90 transition hover:border-gold-light hover:text-gold-light disabled:opacity-50"
        onClick={becomeSpectator}
        disabled={pending}
      >
        <IconEye size={13} />
        <span>Xem</span>
      </button>
    ) : (
      <Button variant="ghost" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm" onClick={becomeSpectator} loading={pending}>
        <IconEye size={15} />
        <span>Chuyển sang xem</span>
      </Button>
    );
  }
  const seatsFree = room.players.filter((p) => p.connected).length < room.config.maxPlayers;
  if (isSpectator && seatsFree) {
    return compact ? (
      <button
        type="button"
        className="pill inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-gold-light transition hover:border-gold-light disabled:opacity-50"
        onClick={becomePlayer}
        disabled={pending}
      >
        <IconChair size={13} />
        <span>Vào bàn</span>
      </button>
    ) : (
      <Button variant="secondary" className="inline-flex items-center gap-1.5 px-4 py-2 text-sm" onClick={becomePlayer} loading={pending}>
        <IconChair size={15} />
        <span>Vào bàn chơi</span>
      </Button>
    );
  }
  return null;
}

/**
 * The HUD balance to render. The authoritative `me.balance` already includes
 * the round's settlement the moment the REVEAL state arrives — long before the
 * cards finish flipping — so during REVEAL we hold the pre-settle value
 * (balance − my delta) until the reveal choreography ends, then release it.
 * The new number and its ±flash thus land together with the ResultOverlay, and
 * the flash equals exactly the round's `result.deltas` entry.
 */
function useDisplayedBalance(me: PlayerView | undefined, room: RoomState, settleBeatMs: number): number {
  const result = room.status === 'REVEAL' ? room.round?.result : undefined;
  const roundNumber = result?.roundNumber ?? null;
  const [settledRound, setSettledRound] = useState<number | null>(null);

  useEffect(() => {
    if (roundNumber == null) return;
    const t = setTimeout(() => setSettledRound(roundNumber), settleBeatMs);
    return () => clearTimeout(t);
  }, [roundNumber, settleBeatMs]);

  if (!me) return 0; // spectator — the HUD balance isn't rendered
  if (result && settledRound !== roundNumber) return me.balance - (result.deltas[me.id] ?? 0);
  return me.balance;
}

/** Smoothly rolls displayed HUD balance toward `target` without touching BalanceFlash. */
function useRollingNumber(target: number, durationMs: number): number {
  const [val, setVal] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const e = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(startVal + (target - startVal) * e);
      fromRef.current = cur;
      setVal(cur);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [target, durationMs]);

  return val;
}

/** Transient +N/−N flash over the HUD balance when it changes (settle, rebuy). */
function BalanceFlash({ balance }: { balance: number }) {
  const prev = useRef(balance);
  const [flash, setFlash] = useState<{ delta: number; at: number } | null>(null);

  useEffect(() => {
    const delta = balance - prev.current;
    prev.current = balance;
    if (delta === 0) return;
    setFlash({ delta, at: performance.now() });
    const t = setTimeout(() => setFlash(null), ANIM.balanceFlashMs);
    return () => clearTimeout(t);
  }, [balance]);

  if (!flash) return null;
  return (
    <span key={flash.at} className={`balance-flash ${flash.delta > 0 ? 'up' : 'down'}`} aria-hidden>
      {flash.delta > 0 ? '+' : ''}
      {formatChips(flash.delta)}
    </span>
  );
}

function DrawerToggle({
  icon,
  title,
  active,
  badge = 0,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  active: boolean;
  /** Unread count rendered as a small bubble on the toggle (0 hides it). */
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`${active ? 'btn-gold' : 'btn-ghost'} relative flex h-11 w-11 items-center justify-center rounded-[3px] shadow-soft`}
    >
      {icon}
      {badge > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-[2px] border border-gold-light/60 bg-suit-red px-1 text-[11px] font-extrabold text-white shadow-soft">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  );
}

/**
 * Full-room theatrical drama cue during REVEAL (inspired by *The Poker Saint*):
 * - Any player hitting Ba Tiên → crimson-and-ink cinema speed-lines burst
 * - Otherwise my Cào 9 or round win → warm golden vertical light beams
 * Fires only once the last reveal flip completes so nothing spoils hidden cards.
 */
function useRevealDrama(room: RoomState, me: PlayerView | undefined): SalonDrama {
  const [drama, setDrama] = useState<SalonDrama>('none');
  const round = room.status === 'REVEAL' ? room.round : null;
  const roundNumber = round?.roundNumber ?? null;
  const hasBaTien = !!(round?.hands && Object.values(round.hands).some((h) => h.baTien));
  const myHand = me && round?.hands ? round.hands[me.id] : undefined;
  const myWon = !!(me && round && seatOutcome(me, round) === 'win');
  const nextDrama: SalonDrama = hasBaTien
    ? 'crimson-burst'
    : myHand?.score === 9 || myWon
      ? 'gold-beams'
      : 'none';

  useEffect(() => {
    setDrama('none');
    if (roundNumber == null || nextDrama === 'none') return;
    const t = setTimeout(() => setDrama(nextDrama), ANIM.flipMs + 60);
    return () => clearTimeout(t);
  }, [roundNumber, nextDrama]);

  return drama;
}

/**
 * Red-ink East Asian chop/seal stamp ("CHỐT CƯỢC / CHIA BÀI") that slams onto
 * the center of the felt as betting closes and the DeckShoe deals face-down cards.
 */
function ClosedBanner({ roundNumber }: { roundNumber: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(true);
    const t = setTimeout(() => setShow(false), ANIM.closedBannerMs);
    return () => clearTimeout(t);
  }, [roundNumber]);
  if (!show) return null;
  return (
    <div className="chop-seal" aria-hidden>
      <span className="chop-seal-ring" />
      <span className="chop-seal-stamp">
        <span className="chop-seal-sub">CHIA BÀI</span>
        <span className="chop-seal-main">CHỐT CƯỢC</span>
      </span>
    </div>
  );
}

/** Centre-felt Cào rùa pot: multi-column white/black casino plaque fortress + gold total. */
function Pot({ round }: { round: RoundView }) {
  const entries = Object.entries(round.bets).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (total <= 0) return null;
  const cols = Math.min(3, Math.max(1, entries.length));
  const heightPerCol = Math.max(3, Math.min(8, Math.round(Math.log10(Math.max(10, total)) * 2)));
  return (
    <div className="pot">
      <div className="plaque-fortress" aria-hidden>
        {Array.from({ length: cols }, (_, c) => (
          <div key={c} className="plaque-stack" style={{ height: `${12 + heightPerCol * 3.5}px` }}>
            {Array.from({ length: heightPerCol }, (_, i) => (
              <span
                key={i}
                className={`plaque-brick ${c % 2 === 1 ? 'onyx' : 'ivory'}`}
                style={{ bottom: `${i * 3.5}px`, zIndex: i }}
              />
            ))}
          </div>
        ))}
      </div>
      <GoldText className="pot-amt">{formatChips(total)}</GoldText>
    </div>
  );
}

function LatencyBadge({ status, latencyMs }: { status: string; latencyMs: number | null }) {
  const reconnecting = status === 'reconnecting';
  const dotCls = reconnecting
    ? 'bg-red-400 animate-pulse'
    : latencyMs == null
      ? 'bg-pearl/40'
      : latencyMs < 100
        ? 'bg-jade'
        : latencyMs < 250
          ? 'bg-gold-light'
          : 'bg-red-400';
  const label = reconnecting ? 'Đang nối…' : latencyMs != null ? `${latencyMs}ms` : '—';
  return (
    <span
      className="pill pointer-events-auto inline-flex items-center gap-1.5 rounded-[3px] px-2 py-1 font-mono text-[10px] font-bold text-pearl/85"
      title="Độ trễ kết nối máy chủ (WebSocket heartbeat)"
    >
      <span className={`h-2 w-2 rounded-full ${dotCls}`} />
      {label}
    </span>
  );
}

function ManageTableModal({
  players,
  spectators,
  myId,
  onClose,
  onKick,
  onTransferCai,
}: {
  players: PlayerView[];
  spectators: RoomState['spectators'];
  myId?: string;
  onClose: () => void;
  onKick: (id: string, isBot?: boolean) => void;
  onTransferCai: (id: string) => void;
}) {
  const others = players.filter((p) => p.id !== myId);
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div className="panel panel-gilt w-full max-w-sm space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold">
            <GoldText>Quản lý bàn</GoldText>
          </h2>
          <button type="button" className="btn-ghost h-8 w-8 rounded-[3px]" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <ul className="max-h-64 space-y-2 overflow-y-auto">
          {others.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-[3px] border border-gold/25 bg-black/25 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-bold text-pearl">{p.name}</div>
                <div className="text-[10px] text-pearl/55">
                  {p.isBot ? 'Bot AI' : p.connected ? 'Trực tuyến' : 'Mất kết nối'}
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {!p.isBot && p.connected && (
                  <button
                    type="button"
                    className="btn-gold inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-[10px] font-bold"
                    onClick={() => onTransferCai(p.id)}
                  >
                    <IconCrown size={11} />
                    <span>Nhường Cái</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost rounded-[3px] px-2 py-1 text-[10px] font-bold text-red-200 hover:border-red-300/60"
                  onClick={() => onKick(p.id, p.isBot)}
                >
                  ✕ Kick
                </button>
              </div>
            </li>
          ))}
          {spectators.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-2 rounded-[3px] border border-gold/15 bg-black/20 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate text-pearl/85">{s.name}</div>
                <div className="inline-flex items-center gap-1 text-[10px] text-pearl/50">
                  <IconEye size={11} />
                  <span>Đang xem</span>
                </div>
              </div>
              <button
                type="button"
                className="btn-ghost rounded-[3px] px-2 py-1 text-[10px] font-bold text-red-200"
                onClick={() => onKick(s.id, false)}
              >
                ✕ Kick
              </button>
            </li>
          ))}
        </ul>

        <Button variant="ghost" className="w-full" onClick={onClose}>
          Đóng
        </Button>
      </div>
    </div>
  );
}

function RevealControls({ canStart, blockedReason }: { canStart: boolean; blockedReason?: string | null }) {
  const nextRound = useGame((s) => s.nextRound);
  const backToLobby = useGame((s) => s.backToLobby);
  const nextPending = useGame((s) => s.pending.next);
  const lobbyPending = useGame((s) => s.pending.lobby);
  return (
    <div className="flex w-fit min-w-[260px] max-w-md items-center justify-center gap-2">
      <Button
        className="flex-1 whitespace-nowrap px-5 py-2 text-xs tab:text-sm"
        onClick={nextRound}
        loading={nextPending}
        disabled={lobbyPending || !canStart}
      >
        {canStart ? 'Chơi tiếp →' : blockedReason ?? 'Chưa đủ điều kiện'}
      </Button>
      <Button
        variant="ghost"
        className="whitespace-nowrap px-4 py-2 text-xs tab:text-sm"
        onClick={backToLobby}
        loading={lobbyPending}
        disabled={nextPending}
      >
        Về sảnh
      </Button>
    </div>
  );
}
