import { useEffect } from 'react';
import { useGame } from '@/app/store/store';
import { ANIM } from '@/config/animation';

export function Toast() {
  const notice = useGame((s) => s.notice);
  const clearNotice = useGame((s) => s.clearNotice);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(clearNotice, ANIM.noticeMs);
    return () => clearTimeout(id);
  }, [notice, clearNotice]);

  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <div className="animate-pop rounded-[3px] border border-gold/70 bg-gradient-to-b from-[#6e1218] to-[#2e070a] px-4 py-2 text-sm font-semibold tracking-wide text-pearl shadow-soft">
        <span className="mr-2 text-gold">◆</span>
        {notice}
        <span className="ml-2 text-gold">◆</span>
      </div>
    </div>
  );
}
