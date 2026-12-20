import { useEffect, useRef, useState } from 'react';
import { useGame } from '@/app/store/store';
import { ANIM } from '@/config/animation';
import { CALLOUTS, REACTIONS } from '@/network/protocol/messages';
import { IconSlam, IconSparkle } from '@/components/Icons';

/** Tappable emoji palette + Table Slam + Quick Callouts (compact popover in bottom-right corner). */
export function ReactionBar({ compact = false }: { compact?: boolean }) {
  const sendReaction = useGame((s) => s.sendReaction);
  const sendTableSlam = useGame((s) => s.sendTableSlam);
  const sendCallout = useGame((s) => s.sendCallout);
  const [open, setOpen] = useState(false);
  const [slamCooldown, setSlamCooldown] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (slamCooldown <= 0) return;
    const t = setTimeout(() => setSlamCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [slamCooldown]);

  useEffect(() => {
    if (!compact || !open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [compact, open]);

  const handleSlam = () => {
    if (slamCooldown > 0) return;
    sendTableSlam();
    setSlamCooldown(Math.ceil(ANIM.tableSlamCooldownMs / 1000));
    setOpen(false);
  };

  if (compact) {
    return (
      <div ref={wrapRef} className="relative">
        {/* Outer wrapper holds `absolute` so `.panel`'s `position: relative` never shifts the button row! */}
        {open && (
          <div className="absolute bottom-full right-0 z-40 mb-2">
            <div
              className="panel panel-gilt w-64 space-y-2.5 p-3 shadow-soft"
              role="menu"
              aria-label="Biểu cảm & tương tác"
            >
              <div className="grid grid-cols-4 gap-1">
                {REACTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      sendReaction(e);
                      setOpen(false);
                    }}
                    className="flex h-10 w-full items-center justify-center rounded-[3px] text-xl transition hover:bg-gold/20 active:scale-90"
                    aria-label={`React ${e}`}
                  >
                    {e}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSlam}
                disabled={slamCooldown > 0}
                className="btn-gold flex w-full items-center justify-center gap-1.5 rounded-[3px] py-1.5 text-xs font-extrabold uppercase tracking-wider disabled:opacity-50"
              >
                <IconSlam size={15} />
                <span>{slamCooldown > 0 ? `Đập bàn (${slamCooldown}s)` : 'Đập bàn!'}</span>
              </button>

              <div className="flex flex-wrap gap-1 border-t border-gold/20 pt-2">
                {CALLOUTS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      sendCallout(c.id);
                      setOpen(false);
                    }}
                    className="btn-ghost rounded-[3px] px-2 py-1 text-[11px] font-semibold"
                  >
                    {c.text}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="Biểu cảm & Đập bàn"
          aria-label="Mở biểu cảm"
          aria-expanded={open}
          className={`${open ? 'btn-gold' : 'btn-ghost'} relative flex h-11 w-11 items-center justify-center rounded-[3px] shadow-soft`}
        >
          <IconSparkle size={19} />
        </button>
      </div>
    );
  }

  return (
    <div className="pill inline-flex flex-wrap justify-center gap-0.5 rounded-[3px] px-1.5 py-1">
      {REACTIONS.map((e) => (
        <button
          key={e}
          onClick={() => sendReaction(e)}
          className="rounded-[2px] px-2 py-0.5 text-lg transition hover:bg-gold/20 active:scale-90"
          aria-label={`React ${e}`}
        >
          {e}
        </button>
      ))}
    </div>
  );
}

/** Overlay of recently-sent reactions floating up and fading. */
export function FloatingReactions() {
  const reactions = useGame((s) => s.reactions);
  const now = Date.now();
  const recent = reactions.filter((r) => now - r.ts < 3400);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 flex justify-center">
      <div className="relative h-0 w-full max-w-3xl">
        {recent.map((r, i) => (
          <div
            key={r.id}
            className="float-up absolute flex flex-col items-center"
            style={{ left: `${10 + ((i * 53) % 80)}%` }}
          >
            <span className="text-3xl drop-shadow">{r.emoji}</span>
            <span className="text-[10px] text-white/60">{r.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
