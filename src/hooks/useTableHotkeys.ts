import { useEffect } from 'react';

interface HotkeyOptions {
  enabled: boolean;
  blocked: boolean;
  status: 'LOBBY' | 'BETTING' | 'DEALING' | 'REVEAL';
  isHost: boolean;
  canStart: boolean;
  hasMe: boolean;
  myReady: boolean;
  flippedMask: [boolean, boolean, boolean];
  use3d: boolean;
  onFlipCard: (index: 0 | 1 | 2) => void;
  onFlipAll: () => void;
  onStartRound: () => void;
  onNextRound: () => void;
  onToggleReady: (nextReady: boolean) => void;
  onResetCam: () => void;
  onSlamTable?: () => void;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.isContentEditable || el.getAttribute('contenteditable') === 'true';
}

/**
 * Desktop table hotkeys:
 * - `1` / `2` / `3`: flip corresponding card in DEALING
 * - `Space`: Flip all (DEALING), Start/Ready (LOBBY), Next round (REVEAL)
 * - `R`: Reset 3D camera
 * - `F`: Slam the table (cooldown enforced)
 * Always bypassed when modifier keys are held, a modal is open, or focus is in an input.
 */
export function useTableHotkeys(opts: HotkeyOptions): void {
  useEffect(() => {
    if (!opts.enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || opts.blocked) return;
      if (isEditableTarget(document.activeElement) || isEditableTarget(e.target)) return;

      const key = e.key;
      if (opts.status === 'DEALING' && (key === '1' || key === '2' || key === '3')) {
        const idx = (Number(key) - 1) as 0 | 1 | 2;
        if (!opts.flippedMask[idx]) {
          e.preventDefault();
          opts.onFlipCard(idx);
        }
        return;
      }

      if (key === ' ') {
        if (opts.status === 'DEALING') {
          if (!opts.flippedMask[0] || !opts.flippedMask[1] || !opts.flippedMask[2]) {
            e.preventDefault();
            opts.onFlipAll();
          }
          return;
        }
        if (opts.status === 'LOBBY') {
          e.preventDefault();
          if (opts.isHost && opts.canStart) opts.onStartRound();
          else if (!opts.isHost && opts.hasMe) opts.onToggleReady(!opts.myReady);
          return;
        }
        if (opts.status === 'REVEAL' && opts.isHost && opts.canStart) {
          e.preventDefault();
          opts.onNextRound();
        }
        return;
      }

      if ((key === 'r' || key === 'R') && opts.use3d) {
        e.preventDefault();
        opts.onResetCam();
        return;
      }

      if ((key === 'f' || key === 'F') && opts.onSlamTable) {
        e.preventDefault();
        opts.onSlamTable();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [opts]);
}
