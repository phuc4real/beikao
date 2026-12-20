import { GoldText } from '@/components/ui';

/**
 * 1930s Shanghai Art Deco × Thần Bài brand emblem:
 * Geometric sunburst-and-diamond brass crest, Playfair "BEIKAO" wordmark
 * (Latin text only), and an iconic vermilion East Asian chop seal (`三張`).
 */
export function BeikaoLogo() {
  return (
    <div className="bk-logo">
      <div className="bk-logo-mark">
        <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden>
          {/* Art Deco stepped diamond & sunburst brass medallion */}
          <polygon
            points="24,2 46,24 24,46 2,24"
            fill="rgba(20, 7, 8, 0.85)"
            stroke="var(--gold)"
            strokeWidth="1.8"
          />
          <polygon
            points="24,7 41,24 24,41 7,24"
            fill="none"
            stroke="var(--gold-light)"
            strokeWidth="1"
            opacity="0.65"
          />
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 45} 24 24)`}
              d="M24 10 L25.6 20 L24 22.5 L22.4 20 Z"
              fill="var(--gold)"
            />
          ))}
          <polygon points="24,19 29,24 24,29 19,24" fill="var(--gold-light)" />
        </svg>
      </div>
      <div className="bk-logo-word">
        <div className="flex items-center gap-2">
          <GoldText className="bk-logo-name">BEIKAO</GoldText>
          <span className="deco-seal" aria-hidden>
            三張
          </span>
        </div>
        <span className="bk-logo-tag">ĐẠI SẢNH BÀI CÀO · 1930</span>
      </div>
    </div>
  );
}
