import { useEffect, useState } from 'react';
import { selectMe, selectMyBet, useGame } from '@/app/store/store';
import { Button, GoldText, Panel } from '@/components/ui';
import { TimerRing } from './TimerRing';
import { flyChipsToPot } from './chipFlight';
import { usePrefs } from '@/utils/prefs';
import { formatChips, moneyShort } from '@/utils/money';
import { playChipStack, playUiClick } from '@/utils/sound';

function clampBet(value: number, minBet: number, maxBet: number, balance: number): number {
  const ceiling = Math.min(maxBet, balance);
  if (ceiling < minBet) return Math.max(0, ceiling);
  return Math.min(ceiling, Math.max(minBet, Math.floor(value)));
}

/**
 * The con's betting bar: server-driven countdown ring, quick-bet chip buttons
 * (multiples of the min bet, clamped to balance/max), Rebet / 2× shortcuts,
 * a fine-tune stepper and the place/clear actions.
 */
export function BettingBar() {
  const room = useGame((s) => s.room);
  const me = useGame(selectMe);
  const placeBet = useGame((s) => s.placeBet);
  const clearBet = useGame((s) => s.clearBet);
  const betPending = useGame((s) => s.pending.bet);
  const lastBet = useGame((s) => s.lastBet);
  const chipStyle = usePrefs((s) => s.chipStyle);
  const round = room?.round ?? null;
  const minBet = room?.config.minBet ?? 10;
  const maxBet = room?.config.maxBet ?? 500;
  const bettingSeconds = room?.config.bettingSeconds ?? 15;
  const myBalance = me?.balance ?? 0;
  // Optimistic so the label flips to "Đổi cược" the instant I tap, not 1s later.
  const currentBet = useGame(selectMyBet);

  const ceiling = Math.min(maxBet, myBalance);
  const [amount, setAmount] = useState(Math.min(Math.max(minBet, currentBet ?? minBet), ceiling));

  useEffect(() => {
    setAmount((a) => Math.min(Math.max(minBet, a), Math.min(maxBet, myBalance)));
  }, [minBet, maxBet, myBalance]);

  // Guard against PhaseSwap keeping BettingBar mounted briefly while BETTING → LOBBY clears `round`.
  if (!room || !me || !round) return null;

  if (!me.ready) {
    return (
      <Panel className="w-full max-w-xl text-center text-pearl/60">Bạn chưa sẵn sàng — ngồi xem ván này.</Panel>
    );
  }
  if (me.balance < minBet) {
    return (
      <Panel className="w-full max-w-xl text-center text-sm text-red-300">
        Không đủ chip để cược — bạn có thể bấm “＋ Nạp chip” ngay khi hết ván.
      </Panel>
    );
  }

  // Quick chips are *additive* denominations (min ×1/5/10/25/50): each click
  // stacks its value onto the stake (clamped to the ceiling) instead of
  // radio-selecting a fixed amount. Only denominations I can afford show up.
  const chips = [1, 5, 10, 25, 50].map((m) => m * minBet).filter((v) => v > 0 && v <= ceiling);
  const step = (d: number) => setAmount((a) => clampBet(a + d, minBet, maxBet, myBalance));
  const rebetVal = lastBet != null && ceiling >= minBet ? clampBet(lastBet, minBet, maxBet, myBalance) : null;

  return (
    <div className="bet-bar panel panel-gilt w-fit max-w-[min(95vw,860px)] flex-wrap justify-center">
      <TimerRing endsAt={round.endsAt} total={bettingSeconds} />

      <div className="bet-chips" role="group" aria-label="Thêm cược nhanh">
        {chips.map((c) => (
          <button
            key={c}
            className={`chip-btn ${chipStyle}`}
            onClick={() => {
              playUiClick();
              step(c);
            }}
            disabled={amount >= ceiling}
            aria-label={`Thêm ${moneyShort(c)}`}
          >
            <span className="chip-face">+{moneyShort(c)}</span>
          </button>
        ))}
      </div>

      <div className="bet-current">
        <span className="bet-current-k">Tiền cược</span>
        <GoldText className="bet-current-v">{formatChips(amount)}</GoldText>
        <div className="mt-1 flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded px-2 text-sm font-bold leading-none"
            onClick={() => step(-minBet)}
            aria-label="Giảm cược"
          >
            −
          </button>
          <button
            type="button"
            className="btn-ghost inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded px-2 text-sm font-bold leading-none"
            onClick={() => step(minBet)}
            aria-label="Tăng cược"
          >
            +
          </button>
          <button
            type="button"
            className="btn-ghost inline-flex h-7 items-center justify-center whitespace-nowrap rounded px-2 text-xs font-semibold leading-none"
            onClick={() => setAmount(clampBet(amount * 2, minBet, maxBet, myBalance))}
            disabled={amount >= ceiling}
          >
            2×
          </button>
          <button
            type="button"
            className="btn-ghost inline-flex h-7 items-center justify-center whitespace-nowrap rounded px-2 text-xs font-semibold leading-none"
            onClick={() => setAmount(ceiling)}
          >
            Tối đa
          </button>
          <button
            type="button"
            className="btn-ghost inline-flex h-7 items-center justify-center whitespace-nowrap rounded px-2 text-xs font-semibold leading-none"
            onClick={() => setAmount(minBet)}
            disabled={amount <= minBet}
          >
            Đặt lại
          </button>
        </div>
      </div>

      <div className="flex min-w-[144px] shrink-0 flex-col items-stretch justify-center gap-1.5">
        <Button
          className="whitespace-nowrap px-4 py-2 text-xs"
          onClick={(e) => {
            // Chips fly to the pot immediately — instant feedback that masks
            // the ~1s intent round trip (the pending state still spins below).
            playChipStack();
            flyChipsToPot(e.currentTarget, chipStyle, moneyShort(amount));
            placeBet(amount);
          }}
          loading={betPending}
        >
          {currentBet ? `Đổi cược (${formatChips(currentBet)})` : 'Đặt cược'}
        </Button>
        {rebetVal != null && currentBet == null && (
          <Button
            variant="secondary"
            className="whitespace-nowrap px-4 py-1.5 text-xs"
            disabled={betPending}
            onClick={(e) => {
              playChipStack();
              flyChipsToPot(e.currentTarget, chipStyle, moneyShort(rebetVal));
              setAmount(rebetVal);
              placeBet(rebetVal);
            }}
          >
            Cược lại ({moneyShort(rebetVal)})
          </Button>
        )}
        {currentBet != null && (
          <Button
            variant="ghost"
            className="whitespace-nowrap px-4 py-1.5 text-xs"
            onClick={clearBet}
            disabled={betPending}
          >
            Xoá cược
          </Button>
        )}
      </div>
    </div>
  );
}

/** What the cái sees during betting: countdown + progress + (host) close / back-to-lobby actions. */
export function CaiBar() {
  const room = useGame((s) => s.room);
  const isHost = useGame((s) => s.isHost());
  const closeBetting = useGame((s) => s.closeBetting);
  const backToLobby = useGame((s) => s.backToLobby);
  const closePending = useGame((s) => s.pending.close);
  const lobbyPending = useGame((s) => s.pending.lobby);
  const round = room?.round ?? null;
  // Guard against PhaseSwap keeping CaiBar mounted briefly while BETTING → LOBBY clears `round`.
  if (!room || !round) return null;
  const isRua = room.config.mode === 'CAO_RUA';
  const cons = room.players.filter((p) => !p.isCai);
  const betCount = isRua
    ? Object.values(round.bets).filter((v) => v > 0).length
    : cons.filter((p) => (round.bets[p.id] ?? 0) > 0).length;

  return (
    <div className="bet-bar panel panel-gilt w-fit max-w-[min(95vw,660px)] flex-wrap justify-center">
      <TimerRing endsAt={round.endsAt} total={room.config.bettingSeconds} />
      <div className="px-1 text-center">
        <div className="text-[10px] uppercase tracking-wider text-pearl/55">Đặt cược</div>
        <div className="whitespace-nowrap font-display text-base font-bold text-pearl tab:text-lg">
          {isRua ? `${betCount}/${room.players.length} người đã vào hũ` : `${betCount}/${cons.length} con đã cược`}
        </div>
      </div>
      {isHost && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="ghost"
            className="whitespace-nowrap px-3.5 py-2 text-xs tab:text-sm"
            onClick={backToLobby}
            loading={lobbyPending}
            disabled={closePending}
            title="Hủy lượt cược này để quay về chọn lại mức cược"
          >
            ← {isRua ? 'Đổi mức cược' : 'Về sảnh'}
          </Button>
          <Button
            className="whitespace-nowrap px-4 py-2 text-xs tab:text-sm"
            onClick={closeBetting}
            loading={closePending}
            disabled={lobbyPending}
          >
            Chốt cược & chia bài
          </Button>
        </div>
      )}
    </div>
  );
}
