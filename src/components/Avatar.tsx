import { useState } from 'react';
import { avatarColor } from '@/utils/colors';

const ALL_PORTRAITS = [
  '/assets/avatars/cao_tien.webp',
  '/assets/avatars/hua_van_cuong.webp',
  '/assets/avatars/phung_trinh_trinh.webp',
  '/assets/avatars/dinh_luc.webp',
] as const;

const NAMED_PORTRAITS: Record<string, string> = {
  'hứa văn cường': '/assets/avatars/hua_van_cuong.webp',
  'phùng trình trình': '/assets/avatars/phung_trinh_trinh.webp',
  'đinh lực': '/assets/avatars/dinh_luc.webp',
  'cao tiến': '/assets/avatars/cao_tien.webp',
};

function pickPortrait(name: string, idx: number): string {
  const key = name.trim().toLowerCase();
  const named = NAMED_PORTRAITS[key];
  if (named) return named;
  if (!key) return ALL_PORTRAITS[Math.abs(idx) % ALL_PORTRAITS.length]!;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ALL_PORTRAITS[(hash >>> 0) % ALL_PORTRAITS.length]!;
}

/**
 * Round avatar with 1930s Shanghai oil-painting portraits for all players
 * (exact match for signature salon personas, deterministic pick from the 4 portraits
 * for every other player, with an initial-letter fallback if offline) and an
 * optional gold "Cái" (dealer) pill — shared by home, lobby, table seats, and chat.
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
  const portrait = pickPortrait(name, idx);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPortrait = failedSrc !== portrait;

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
