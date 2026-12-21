import { useState } from 'react';
import { avatarColor } from '@/utils/colors';

const BOT_PORTRAITS: Record<string, string> = {
  'hứa văn cường': '/assets/avatars/hua_van_cuong.webp',
  'phùng trình trình': '/assets/avatars/phung_trinh_trinh.webp',
  'đinh lực': '/assets/avatars/dinh_luc.webp',
  'cao tiến': '/assets/avatars/cao_tien.webp',
};

/**
 * Round avatar with 1930s Shanghai oil-painting portraits for known salon personas
 * (falling back to a deterministic initial badge for custom players) and an
 * optional gold "Cái" (dealer) pill — shared by lobby, table seats, and chat.
 */
export function Avatar({
  name,
  idx,
  isCai = false,
  small = false,
}: {
  name: string;
  idx: number;
  isCai?: boolean;
  small?: boolean;
}) {
  const c = avatarColor(idx);
  const portrait = BOT_PORTRAITS[name.trim().toLowerCase()];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPortrait = !!portrait && failedSrc !== portrait;

  return (
    <span
      className={`seat-ava ${small ? 'seat-ava-sm' : ''}`}
      style={{ background: `linear-gradient(150deg, ${c}, ${c}99)` }}
      aria-hidden
    >
      {showPortrait ? (
        <img
          src={portrait}
          alt=""
          draggable={false}
          className="h-full w-full rounded-full object-cover object-top ring-1 ring-gold/55"
          onError={() => setFailedSrc(portrait)}
        />
      ) : (
        <span>{(name.trim()[0] ?? '?').toUpperCase()}</span>
      )}
      {isCai && <span className="seat-dealer">Cái</span>}
    </span>
  );
}
