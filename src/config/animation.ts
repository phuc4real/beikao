/**
 * Centralized animation / UX timing config (milliseconds) — the single source of
 * truth for the table "feel". Tune the game's pacing here.
 *
 * JS reads `ANIM` directly. The CSS-coupled durations (deal flight, flip
 * half-turn, card sheen, deck shuffle, balance flash, phase crossfade) are
 * published as `--anim-*` custom properties by `applyAnimationVars()` (called
 * once at startup) and referenced as `var(--anim-*)` in the stylesheets — so
 * each number lives in exactly one place.
 */
export const ANIM = {
  // ── deal ("chia bài") ────────────────────────────────────────────────
  /** Gap between two consecutive dealt cards (round-robin across seats). */
  dealStepMs: 55,
  /** Flight time of one card from the deck shoe to its seat. CSS: `.deal-fly`. */
  dealFlightMs: 360,
  /** Drop-in-place entrance when there's no felt to fly from. CSS: `.deal-in`. */
  dealInMs: 260,
  /** Riffle-shuffle duration on the DeckShoe when a new round opens. */
  shuffleMs: 540,

  // ── flip ("lật bài") ─────────────────────────────────────────────────
  /** Full reveal flip (both half-turns). */
  flipMs: 300,
  /** One half-turn (face-down → edge, then edge → face-up). CSS: `.flip-half`. = flipMs / 2. */
  flipHalfMs: 150,
  /** Specular sheen sweep across a freshly flipped card face. CSS: `.card-sheen`. */
  sheenMs: 420,

  // ── reveal staggering (suspense; the cái flips last) ─────────────────
  /** Extra delay per seat before its hand flips. */
  seatFlipStaggerMs: 115,
  /** Extra delay per card within a hand. */
  cardFlipStaggerMs: 65,
  /** Drama beat before the first flip of the reveal. */
  flipLeadMs: 110,
  /** My-hand flip lead when I'm a con (not the cái). */
  conFlipLeadMs: 95,
  /** Pause after the last flip before the result overlay + HUD balance settle. */
  settleBeatMs: 650,
  /** First-flip lead for a history-replay hand. */
  replayLeadMs: 60,

  // ── chips / plaques ──────────────────────────────────────────────────
  /** Plaque/chip-flight duration (bet button → my seat plaque stack). */
  chipFlightMs: 420,
  /** Stagger between flying plaques. */
  chipStaggerMs: 55,
  /** Plaque slide duration toward the winner during REVEAL. */
  plaqueSlideMs: 480,
  /** Delay before losing plaques start sliding toward the winner. */
  plaqueSlideDelayMs: 420,
  /** Rolling numeric chip counter duration. */
  chipRollMs: 520,

  // ── 3D transitions & camera feel ─────────────────────────────────────
  /** Sweep-back duration when old cards gather to the deck between rounds. */
  cardSweepMs: 380,
  /** Decaying camera micro-shake duration (jackpot / table slam). */
  cameraShakeMs: 280,
  /** Anti-spam cooldown for Table Slam. */
  tableSlamCooldownMs: 3000,

  // ── banners / flashes / misc ─────────────────────────────────────────
  /** HUD ±delta balance flash. CSS: `balanceFlash`. */
  balanceFlashMs: 1200,
  /** Red chop-seal "CHỐT CƯỢC" stamp lifetime at the start of deal. */
  closedBannerMs: 1050,
  /** Phase crossfade in. CSS: `phaseEnter`. */
  phaseEnterMs: 180,
  /** Phase crossfade out. CSS: `phaseLeave` (and the PhaseSwap cleanup timeout). */
  phaseLeaveMs: 150,
  /** "Đã sao chép" invite-copied confirmation. */
  inviteCopiedMs: 1500,
  /** Toast notice lifetime. */
  noticeMs: 3000,
  /** Chat popup-bubble lifetime when the chat drawer is closed. */
  chatPopupMs: 5000,
} as const;

/**
 * Publish the CSS-coupled durations onto `:root` as `--anim-*` custom properties.
 * Call once before the first render (see main.tsx). The stylesheets reference
 * these via `var(--anim-*, <fallback>)`, the fallbacks mirroring the values above.
 */
export function applyAnimationVars(root: HTMLElement = document.documentElement): void {
  const set = (name: string, ms: number) => root.style.setProperty(name, `${ms}ms`);
  set('--anim-deal-flight', ANIM.dealFlightMs);
  set('--anim-deal-in', ANIM.dealInMs);
  set('--anim-shuffle', ANIM.shuffleMs);
  set('--anim-flip-half', ANIM.flipHalfMs);
  set('--anim-sheen', ANIM.sheenMs);
  set('--anim-balance-flash', ANIM.balanceFlashMs);
  set('--anim-phase-enter', ANIM.phaseEnterMs);
  set('--anim-phase-leave', ANIM.phaseLeaveMs);
}
