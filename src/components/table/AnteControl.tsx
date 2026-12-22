import { useEffect, useState } from 'react';
import { selectMe, useGame } from '@/app/store/store';
import { Button, GoldText } from '@/components/ui';
import { usePrefs } from '@/utils/prefs';
import { formatChips, moneyShort } from '@/utils/money';
import { MIN_PLAYERS } from '@/features/room/types';

/** Ante presets the cái can tap directly (these SET the value, not add to it). */
const PRESETS = [10, 20, 50, 100, 200, 500];
const ANTE_MIN = 1;
const ANTE_MAX = 100_000; // matches the settings form's ceiling

/**
 * Cào rùa: the cái tunes the shared per-player ante right on the table — in
 * LOBBY and between rounds at REVEAL (the authority accepts UPDATE_CONFIG
 * anywhere outside BETTING/DEALING) — no settings drawer needed.
 *
 * Clamped to the host's own chip balance so the cái can never set an ante
 * above what they can afford (mirrored server-side in GameAuthority).
 */
export function AnteControl() {
  const room = useGame((s) => s.room);
  const me = useGame(selectMe);
  const updateConfig = useGame((s) => s.updateConfig);
  const pending = useGame((s) => s.pending.config);
  const chipStyle = usePrefs((s) => s.chipStyle);
  const ante = room?.config.minBet ?? ANTE_MIN;

  const myBalance = me?.balance ?? 0;
  const ceiling = Math.min(ANTE_MAX, Math.max(ANTE_MIN, myBalance));
  const clamp = (v: number) => Math.min(ceiling, Math.max(ANTE_MIN, Math.round(v)));

  const [draft, setDraft] = useState(() => clamp(ante));
  // Server confirmed the change (or host balance dropped after a loss) — keep draft valid.
  useEffect(() => setDraft(Math.min(ceiling, Math.max(ANTE_MIN, Math.round(ante)))), [ante, ceiling]);

  if (!room) return null;

  const overMyBalance = draft > myBalance;
  const anteTooHighNow = ante > myBalance;
  const dirty = draft !== ante;

  const readyConnected = room.players.filter((p) => p.connected && (p.ready || p.isCai));
  const affordableCount = readyConnected.filter((p) => p.balance >= draft).length;

  return (
    <div className="bet-bar panel panel-gilt w-fit max-w-[min(95vw,860px)] flex-wrap justify-center">
      <div className="bet-chips" role="group" aria-label="Chọn nhanh mức cược">
        {PRESETS.map((v) => {
          const disabled = v > myBalance;
          return (
            <button
              key={v}
              className={`chip-btn ${chipStyle} ${draft === v ? 'sel' : ''}`}
              onClick={() => setDraft(v)}
              disabled={disabled}
              aria-pressed={draft === v}
              aria-label={`Mức cược ${moneyShort(v)}`}
              title={disabled ? 'Vượt quá số dư của bạn' : `Đặt mức cược ${formatChips(v)}`}
            >
              <span className="chip-face">{moneyShort(v)}</span>
            </button>
          );
        })}
      </div>

      <div className="bet-current">
        <span className="bet-current-k">Mức cược / người</span>
        <GoldText className="bet-current-v">{formatChips(draft)}</GoldText>
        <div className="mt-1 flex items-center gap-1">
          <button
            type="button"
            className="btn-ghost inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded px-2 text-sm font-bold leading-none"
            onClick={() => setDraft((v) => clamp(v - 10))}
            disabled={draft <= ANTE_MIN}
            aria-label="Giảm mức cược"
          >
            −
          </button>
          <button
            type="button"
            className="btn-ghost inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded px-2 text-sm font-bold leading-none"
            onClick={() => setDraft((v) => clamp(v + 10))}
            disabled={draft >= ceiling || myBalance < ANTE_MIN}
            aria-label="Tăng mức cược"
          >
            +
          </button>
          {myBalance >= ANTE_MIN && (
            <button
              type="button"
              className="btn-ghost inline-flex h-7 items-center justify-center whitespace-nowrap rounded px-2 text-xs font-semibold leading-none"
              onClick={() => setDraft(ceiling)}
              disabled={draft === ceiling}
            >
              Tối đa
            </button>
          )}
        </div>
        <span
          className={`mt-1 whitespace-nowrap text-[11px] font-semibold ${
            overMyBalance || affordableCount < MIN_PLAYERS ? 'text-red-300' : 'text-pearl/60'
          }`}
        >
          {myBalance < ANTE_MIN
            ? 'Bạn đã hết chip'
            : anteTooHighNow && !dirty
              ? `Số dư (${formatChips(myBalance)}) < mức cược hiện tại`
              : `${affordableCount}/${readyConnected.length} người đủ chip`}
        </span>
      </div>

      <Button
        className="shrink-0 whitespace-nowrap px-4 py-2.5 text-xs tab:text-sm"
        onClick={() => updateConfig({ minBet: clamp(draft) })}
        disabled={!dirty || overMyBalance || myBalance < ANTE_MIN}
        loading={pending}
      >
        {dirty ? 'Đổi mức cược' : anteTooHighNow ? 'Hãy giảm mức cược' : 'Mức cược hiện tại'}
      </Button>
    </div>
  );
}
