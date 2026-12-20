import { useEffect, useState } from 'react';
import { IconLock, IconShieldCheck } from '@/components/Icons';
import { verifyRound, type FairnessStatus } from '@/features/room/fairness';
import type { RoundView } from '@/features/room/types';

function useFairness(round: RoundView | null): FairnessStatus {
  const [status, setStatus] = useState<FairnessStatus>({ state: 'pending' });
  const key = round ? `${round.roundNumber}:${round.hostSeedRevealed ?? ''}` : '';

  useEffect(() => {
    if (!round || !round.hostSeedRevealed) {
      setStatus({ state: 'pending' });
      return;
    }
    let cancelled = false;
    setStatus({ state: 'verifying' });
    verifyRound(round).then((s) => {
      if (!cancelled) setStatus(s);
    });
    return () => {
      cancelled = true;
    };
    // Re-verify only when the round or its revealed seed changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return status;
}

export function FairnessBadge({ round }: { round: RoundView }) {
  const status = useFairness(round);
  const [open, setOpen] = useState(false);

  let chip: { icon?: React.ReactNode; text: string; cls: string };
  switch (status.state) {
    case 'pending':
      chip = { icon: <IconLock size={13} />, text: 'Bộ bài đã niêm phong', cls: 'pill text-pearl/75' };
      break;
    case 'verifying':
      chip = { text: '… đang xác minh', cls: 'pill text-pearl/75' };
      break;
    case 'ok':
      chip = { icon: <IconShieldCheck size={14} />, text: 'Đã xác minh công bằng', cls: 'bg-jade-deep/40 text-jade ring-1 ring-jade/40' };
      break;
    case 'failed':
      chip = { text: `✗ ${status.reason}`, cls: 'bg-red-600/40 text-red-200' };
      break;
  }

  return (
    <div className="text-xs">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1 text-[11px] font-semibold tracking-wide ${chip.cls}`}
        title="Bằng chứng công bằng (provably fair)"
      >
        {chip.icon}
        <span>{chip.text}</span>
      </button>
      {open && (
        <div className="panel mt-1.5 space-y-1 break-all p-2.5 font-mono text-[10px] text-pearl-2/75">
          <div>commit: {round.deckCommitment ?? '—'}</div>
          <div>host seed: {round.hostSeedRevealed ?? '(ẩn đến khi lật)'}</div>
          <div>player seeds: {Object.keys(round.playerSeeds ?? {}).length}</div>
        </div>
      )}
    </div>
  );
}
