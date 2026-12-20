import { useState } from 'react';
import type { DirectoryRoom } from '@/network/cf/rooms';
import { useRoomDirectory } from '@/hooks/useRoomDirectory';
import { IconBot, IconCards2D, IconEye, IconLock, IconPlus } from '@/components/Icons';
import { Button } from '@/components/ui';

const MODE_LABEL: Record<DirectoryRoom['mode'], string> = {
  CAO_CAI: 'Cào cái',
  CAO_RUA: 'Cào rùa',
};

type ModeFilter = 'ALL' | DirectoryRoom['mode'];

/** 8-point star crest (from the handoff's lobby tier icons), themed per mode. */
function TierCrest({ mode }: { mode: DirectoryRoom['mode'] }) {
  const [c0, c1] = mode === 'CAO_RUA' ? ['#6fd3a8', '#1f6b4c'] : ['#f4e3a8', '#c79a44'];
  return (
    <svg viewBox="0 0 48 48" width="46" height="46" className="shrink-0" aria-hidden>
      <defs>
        <linearGradient id={`tg-${mode}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c0} />
          <stop offset="100%" stopColor={c1} />
        </linearGradient>
      </defs>
      <path
        d="M24 3l5.5 4h7l2 6.5 4.5 5-2 6.5 1 7-6 3-3.5 6-6-2.5L20 48l-3.5-6-6-3 1-7-2-6.5 4.5-5 2-6.5h7z"
        fill={`url(#tg-${mode})`}
        stroke="rgba(0,0,0,.25)"
        strokeWidth="1"
      />
      <circle cx="24" cy="22" r="9" fill="rgba(255,255,255,.25)" stroke="rgba(0,0,0,.2)" />
      <text x="24" y="27" textAnchor="middle" fontSize="11" fontWeight="800" fill="#3a2606" fontFamily="serif">
        爻
      </text>
    </svg>
  );
}

interface Props {
  /** Join the chosen room (optionally as a spectator). */
  onJoin: (code: string, asSpectator?: boolean) => void;
  canJoin: boolean;
  onCreateRoom?: () => void;
  onQuickBot?: () => void;
}

export function RoomBrowser({ onJoin, canJoin, onCreateRoom, onQuickBot }: Props) {
  const { rooms, loading } = useRoomDirectory();
  const [q, setQ] = useState('');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');

  const query = q.trim().toLowerCase();
  const list = rooms.filter((r) => {
    if (modeFilter !== 'ALL' && r.mode !== modeFilter) return false;
    if (!query) return true;
    return (r.name ?? '').toLowerCase().includes(query) || r.code.toLowerCase().includes(query);
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Tất cả' },
              { id: 'CAO_CAI', label: 'Cào cái' },
              { id: 'CAO_RUA', label: 'Cào rùa' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setModeFilter(f.id)}
              className={`rounded-[3px] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider transition ${
                modeFilter === f.id ? 'btn-gold' : 'btn-ghost'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="flex min-w-0 flex-1 max-w-56 items-center gap-2">
          <span className="text-lg text-gold" aria-hidden>
            ⌕
          </span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm sảnh..."
            className="lq-input w-full min-w-0 px-3 py-1.5 text-sm"
          />
        </label>
      </div>

      {!canJoin && rooms.length > 0 && <p className="text-xs text-gold-light/80">Nhập danh xưng ở menu để vào sảnh.</p>}

      {loading ? (
        <p className="py-8 text-center text-sm text-pearl/45">Đang tải danh sách sảnh…</p>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[3px] border border-gold/20 bg-black/20 px-4 py-8 text-center">
          <p className="text-sm text-pearl/60">
            {rooms.length === 0
              ? 'Chưa có sảnh công khai nào đang mở.'
              : 'Không tìm thấy sảnh phù hợp bộ lọc.'}
          </p>
          {rooms.length === 0 && (onCreateRoom || onQuickBot) && (
            <div className="flex flex-wrap justify-center gap-2">
              {onCreateRoom && (
                <Button className="inline-flex items-center gap-1.5 px-4 py-2 text-xs" onClick={onCreateRoom}>
                  <IconPlus size={13} />
                  <span>Tạo sảnh mới</span>
                </Button>
              )}
              {onQuickBot && (
                <Button variant="secondary" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs" onClick={onQuickBot}>
                  <IconBot size={14} />
                  <span>Chơi thử với Bot</span>
                </Button>
              )}
            </div>
          )}
        </div>
      ) : (
        <ul className="grid max-h-[56dvh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => {
            const full = r.player_count >= r.max_players;
            const inLobby = r.status === 'LOBBY';
            const hot = inLobby && !full && r.player_count / r.max_players >= 0.75;
            return (
              <li key={r.code} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  className="lb-room panel panel-gilt w-full flex-1"
                  onClick={() => onJoin(r.code, full || !inLobby)}
                  disabled={!canJoin}
                >
                  {hot && <span className="lb-hot">SẢNH NÓNG</span>}
                  <div className="flex items-center gap-3">
                    <TierCrest mode={r.mode} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate font-display text-lg font-bold leading-tight text-pearl">
                        {r.has_pin ? <IconLock size={14} className="text-gold-light" /> : null}
                        <span className="truncate">{r.name ?? r.code}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] tracking-wide">
                        <span className="text-gold">{MODE_LABEL[r.mode]}</span>
                        <span className="text-pearl/35">·</span>
                        <span className={`inline-flex items-center gap-1 ${inLobby ? 'text-jade' : 'text-gold-light/85'}`}>
                          {inLobby ? (
                            '● Đang chờ'
                          ) : (
                            <>
                              <IconCards2D size={12} />
                              <span>Đang chơi</span>
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase tracking-wider text-pearl/50">Mã phòng</span>
                      <span className="font-mono text-sm font-semibold text-pearl-2">{r.code}</span>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      <span className="text-[10px] uppercase tracking-wider text-pearl/50">Người chơi</span>
                      <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold">
                        <span className="lb-live" />
                        {r.player_count}/{r.max_players}
                      </span>
                    </div>
                  </div>
                  <div className="lb-bar">
                    <div
                      className="lb-bar-fill"
                      style={{ width: `${Math.min(100, (r.player_count / r.max_players) * 100)}%` }}
                    />
                  </div>
                  <span className="lb-enter inline-flex items-center gap-1.5">
                    {full ? (
                      <>
                        <IconEye size={13} />
                        <span>Vào xem (Đã đầy)</span>
                      </>
                    ) : inLobby ? (
                      'Vào sảnh →'
                    ) : (
                      <>
                        <IconEye size={13} />
                        <span>Vào xem</span>
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
