import { Component, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '@/app/store/store';
import { IconLock } from '@/components/Icons';
import { Button, GoldText } from '@/components/ui';
import { Stage } from '@/components/Stage';
import { GameTable } from '@/components/GameTable';
import { Toast } from '@/components/Toast';

export function RoomPage() {
  const navigate = useNavigate();
  const room = useGame((s) => s.room);
  const status = useGame((s) => s.status);
  const fatal = useGame((s) => s.fatal);
  const me = useGame((s) => s.me);
  const pinChallenge = useGame((s) => s.pinChallenge);
  const submitPin = useGame((s) => s.submitPin);
  const leave = useGame((s) => s.leave);

  const tryReconnect = useGame((s) => s.tryReconnect);

  // On a page refresh the in-memory session is gone. Try to silently rejoin the
  // stored room; if there's nothing to rejoin, bounce home.
  useEffect(() => {
    if (status === 'idle' && !me && !pinChallenge) {
      if (!tryReconnect()) navigate('/', { replace: true });
    }
  }, [status, me, pinChallenge, tryReconnect, navigate]);

  const goHome = () => {
    leave();
    navigate('/', { replace: true });
  };

  if (pinChallenge) {
    return (
      <Centered>
        <PinPrompt
          roomId={pinChallenge.roomId}
          error={pinChallenge.error}
          onSubmit={submitPin}
          onCancel={goHome}
        />
      </Centered>
    );
  }

  if (fatal) {
    return (
      <Centered>
        <p className="text-lg font-semibold text-red-300">{fatal}</p>
        <Button onClick={goHome}>Về trang chủ</Button>
      </Centered>
    );
  }

  if (!room) {
    return (
      <Centered>
        <div className="table-skeleton" aria-hidden />
        <div className="animate-pulse text-white/70">Đang vào bàn…</div>
        <Button variant="ghost" onClick={goHome}>
          Huỷ
        </Button>
      </Centered>
    );
  }

  return (
    <RoomErrorBoundary onHome={goHome}>
      <GameTable />
      {status === 'reconnecting' && <ReconnectingBanner />}
      <Toast />
    </RoomErrorBoundary>
  );
}

function PinPrompt({
  roomId,
  error,
  onSubmit,
  onCancel,
}: {
  roomId: string;
  error: string | null;
  onSubmit: (pin: string) => void;
  onCancel: () => void;
}) {
  const [pin, setPin] = useState('');
  const valid = /^\d{4}$/.test(pin);
  return (
    <form
      className="panel panel-gilt z-10 w-full max-w-xs space-y-4 p-5 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(pin);
      }}
    >
      <h2 className="flex items-center justify-center gap-2 font-display text-lg font-extrabold text-gold-light">
        <IconLock size={18} />
        <GoldText>Phòng {roomId}</GoldText>
      </h2>
      <p className="text-xs text-pearl/70">Nhập mã PIN 4 chữ số để vào phòng.</p>
      <input
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        inputMode="numeric"
        maxLength={4}
        placeholder="••••"
        className="lq-input mx-auto w-36 px-3 py-2 text-center font-mono text-lg tracking-[0.35em]"
        autoFocus
      />
      {error && <p className="text-xs font-semibold text-red-300">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={!valid}>
          Vào phòng
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Trang chủ
        </Button>
      </div>
    </form>
  );
}

class RoomErrorBoundary extends Component<
  { children: ReactNode; onHome: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <Centered>
          <p className="text-lg font-semibold text-red-300">Giao diện bàn gặp sự cố tạm thời.</p>
          <div className="flex gap-2">
            <Button onClick={() => this.setState({ error: null })}>Thử lại</Button>
            <Button variant="ghost" onClick={this.props.onHome}>
              Về trang chủ
            </Button>
          </div>
        </Centered>
      );
    }
    return this.props.children;
  }
}

function ReconnectingBanner() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center">
      <div className="pill animate-pop flex items-center gap-2 rounded-full px-4 py-2 text-sm text-gold-light shadow-soft">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
        Đang kết nối lại…
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      <Stage variant="salon" motif="cloud" />
      {children}
    </main>
  );
}
