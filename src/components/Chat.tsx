import { useEffect, useRef, useState } from 'react';
import { IconChat } from '@/components/Icons';
import { useGame } from '@/app/store/store';
import type { ChatMessage } from '@/features/room/types';

const EMPTY_CHAT: ChatMessage[] = [];

/**
 * Always-visible Art Deco chat box anchored at the bottom-left of the table.
 * Includes a tiny optional collapse toggle for cramped phone screens, defaulting
 * to open so messages are always readable live.
 */
export function Chat({ className = '' }: { className?: string }) {
  const chat = useGame((s) => s.room?.chat ?? EMPTY_CHAT);
  const sendChat = useGame((s) => s.sendChat);
  const [text, setText] = useState('');
  const [minimized, setMinimized] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!minimized) endRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.length, minimized]);

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    sendChat(t);
    setText('');
  };

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="panel panel-gilt pointer-events-auto flex items-center gap-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gold-light transition hover:border-gold-light"
      >
        <IconChat size={14} />
        <span>Trò chuyện</span>
        {chat.length > 0 && <span className="text-pearl/55">({chat.length})</span>}
      </button>
    );
  }

  return (
    <div className={`panel flex flex-col !bg-[#120506]/80 ${className}`}>
      <div className="flex items-center justify-between border-b border-gold/25 px-3 py-1.5">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold/85">◆ Trò chuyện</span>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          className="rounded-[2px] px-1.5 text-xs font-bold text-pearl/55 transition hover:bg-gold/15 hover:text-gold-light"
          title="Thu gọn khung chat"
          aria-label="Thu gọn khung chat"
        >
          −
        </button>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-3 py-2 text-xs leading-relaxed tab:text-sm">
        {chat.length === 0 && <p className="text-pearl/35">Chưa có tin nhắn…</p>}
        {chat.map((m) => (
          <p key={m.id} className="break-words">
            <span className="font-bold text-gold">{m.name}: </span>
            <span className="text-pearl/90">{m.text}</span>
          </p>
        ))}
        <div ref={endRef} />
      </div>
      <div className="flex gap-1.5 border-t border-gold/20 p-1.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          maxLength={200}
          placeholder="Nhắn tin…"
          className="lq-input min-w-0 flex-1 px-2.5 py-1.5 text-xs tab:text-sm"
        />
        <button
          type="button"
          onClick={submit}
          className="btn-ghost rounded-[3px] px-2.5 text-xs font-bold uppercase tracking-wider"
        >
          Gửi
        </button>
      </div>
    </div>
  );
}
