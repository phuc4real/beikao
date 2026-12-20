export type SalonDrama = 'none' | 'gold-beams' | 'crimson-burst';

/**
 * Atmospheric backdrop:
 * - `variant="lacquer"` (default, Home / menus): Vietnamese "Lacquer & Gold"
 *   radial gradient + grain + vignette + repeating fret/cloud motif.
 * - `variant="salon"` (in-game table): 1930s Art Deco Grand Gambling Salon
 *   inspired by *The Poker Saint* — warm mahogany wood-paneled hall, glowing
 *   sunburst arched fanlight window, potted palm silhouettes, brass stanchions
 *   with crimson velvet ropes, formalwear spectator silhouettes, overhead
 *   theatrical spotlight, and optional full-room dramatic VFX bursts on big
 *   reveals (Cào 9 / Ba Tiên).
 */
export function Stage({
  motif = 'fret',
  variant = 'lacquer',
  drama = 'none',
}: {
  motif?: 'fret' | 'cloud';
  variant?: 'lacquer' | 'salon';
  drama?: SalonDrama;
}) {
  if (variant === 'salon') {
    return (
      <div className={`bk-stage bk-salon ${drama !== 'none' ? `drama-${drama}` : ''}`} aria-hidden>
        {/* Subtle Vietnamese cloud motif blended deep into the mahogany walls */}
        <div className={`bk-motif motif-${motif}`} />

        {/* 1930s Art Deco Ballroom architecture: wood slats, glowing arched
            sunburst window, wall sconces, tropical palms, velvet ropes & crowd */}
        <svg
          className="salon-scene"
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id="salonAmberGlow" cx="50%" cy="22%" r="65%">
              <stop offset="0%" stopColor="#ffdfa0" stopOpacity="0.48" />
              <stop offset="35%" stopColor="#c97a2b" stopOpacity="0.22" />
              <stop offset="75%" stopColor="#3c0e11" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#120405" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="fanlightGlow" cx="50%" cy="80%" r="70%">
              <stop offset="0%" stopColor="#fff4cf" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#f1c56d" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#9c541b" stopOpacity="0.1" />
            </radialGradient>
            <linearGradient id="sconceLight" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff6d6" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#d9963a" stopOpacity="0.15" />
            </linearGradient>
            <linearGradient id="brassPost" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7a5418" />
              <stop offset="45%" stopColor="#f5df9c" />
              <stop offset="100%" stopColor="#6b4712" />
            </linearGradient>
            <linearGradient id="velvetRope" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a81d29" />
              <stop offset="55%" stopColor="#6b0d15" />
              <stop offset="100%" stopColor="#360509" />
            </linearGradient>
            <linearGradient id="wallPanel" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#461310" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#1b0607" stopOpacity="0.92" />
            </linearGradient>
          </defs>

          {/* Wood-paneled Art Deco pilasters / wall ribs */}
          <g fill="url(#wallPanel)" opacity="0.85">
            {[60, 180, 300, 420, 1180, 1300, 1420, 1540].map((x) => (
              <rect key={x} x={x} y="0" width="46" height="560" rx="2" />
            ))}
          </g>
          <g stroke="#d9b25e" strokeOpacity="0.14" strokeWidth="1.5">
            {[60, 180, 300, 420, 1180, 1300, 1420, 1540].map((x) => (
              <line key={x} x1={x + 23} y1="0" x2={x + 23} y2="540" />
            ))}
            <line x1="0" y1="510" x2="1600" y2="510" strokeOpacity="0.2" />
          </g>

          {/* Arched Art Deco Sunburst Fanlight Window (center back) */}
          <g transform="translate(800, 290)">
            <path d="M -290 0 A 290 250 0 0 1 290 0 Z" fill="url(#fanlightGlow)" opacity="0.46" />
            <path
              d="M -290 0 A 290 250 0 0 1 290 0 Z"
              fill="none"
              stroke="#e8c373"
              strokeOpacity="0.42"
              strokeWidth="4"
            />
            <path
              d="M -180 0 A 180 155 0 0 1 180 0"
              fill="none"
              stroke="#e8c373"
              strokeOpacity="0.3"
              strokeWidth="2.5"
            />
            <path
              d="M -85 0 A 85 74 0 0 1 85 0"
              fill="none"
              stroke="#e8c373"
              strokeOpacity="0.3"
              strokeWidth="2"
            />
            {/* Sunburst mullions */}
            {[-75, -52, -30, -10, 10, 30, 52, 75].map((deg) => {
              const rad = ((deg - 90) * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1="0"
                  y1="0"
                  x2={Math.cos(rad) * 290}
                  y2={Math.sin(rad) * 250}
                  stroke="#2a0909"
                  strokeOpacity="0.52"
                  strokeWidth="4"
                />
              );
            })}
            <line x1="-296" y1="0" x2="296" y2="0" stroke="#e8c373" strokeOpacity="0.38" strokeWidth="4" />
          </g>

          {/* Warm Art Deco Wall Sconces (left & right) */}
          {[240, 480, 1120, 1360].map((cx) => (
            <g key={cx} transform={`translate(${cx}, 145)`} opacity="0.72">
              <ellipse cx="0" cy="0" rx="56" ry="72" fill="url(#sconceLight)" opacity="0.22" />
              <rect x="-9" y="-24" width="18" height="44" rx="5" fill="#fff2c2" opacity="0.82" />
              <rect x="-12" y="-28" width="24" height="5" rx="2" fill="#d9b25e" />
              <rect x="-12" y="18" width="24" height="6" rx="2" fill="#d9b25e" />
            </g>
          ))}

          {/* Tropical Potted Palm Silhouettes (1930s Shanghai ballroom mood) */}
          <g fill="#120305" opacity="0.62">
            {/* Left palm cluster */}
            <g transform="translate(110, 290)">
              <path d="M0,180 Q-10,40 -120,-80 Q-30,-40 10,40 Z" />
              <path d="M0,180 Q20,20 140,-95 Q45,-20 15,65 Z" />
              <path d="M0,180 Q-40,30 -170,10 Q-70,25 -10,80 Z" />
              <path d="M0,180 Q50,50 175,-15 Q75,35 15,95 Z" />
              <path d="M0,180 Q-15,-10 -35,-150 Q15,-55 15,50 Z" />
            </g>
            {/* Right palm cluster */}
            <g transform="translate(1490, 290) scale(-1, 1)">
              <path d="M0,180 Q-10,40 -120,-80 Q-30,-40 10,40 Z" />
              <path d="M0,180 Q20,20 140,-95 Q45,-20 15,65 Z" />
              <path d="M0,180 Q-40,30 -170,10 Q-70,25 -10,80 Z" />
              <path d="M0,180 Q50,50 175,-15 Q75,35 15,95 Z" />
              <path d="M0,180 Q-15,-10 -35,-150 Q15,-55 15,50 Z" />
            </g>
          </g>

          {/* Stylized 1930s Formalwear Spectators standing behind VIP ropes */}
          <g opacity="0.52">
            {[
              { x: 115, suit: '#14090b', shirt: '#e8dcc2', gown: false, h: 1.0 },
              { x: 225, suit: '#cfc2a8', shirt: '#f8f2e4', gown: false, h: 1.04 },
              { x: 330, suit: '#5f1119', shirt: '#5f1119', gown: true, h: 0.96 },
              { x: 430, suit: '#180c0e', shirt: '#e6dac0', gown: false, h: 1.02 },
              { x: 540, suit: '#d4c7ae', shirt: '#d4c7ae', gown: true, h: 0.98 },
              { x: 1060, suit: '#150a0c', shirt: '#e6dac0', gown: false, h: 1.03 },
              { x: 1165, suit: '#6e141c', shirt: '#6e141c', gown: true, h: 0.97 },
              { x: 1270, suit: '#d2c5ac', shirt: '#f7f0e2', gown: false, h: 1.02 },
              { x: 1380, suit: '#170a0c', shirt: '#e6dac0', gown: false, h: 1.0 },
              { x: 1485, suit: '#2c1114', shirt: '#2c1114', gown: true, h: 0.95 },
            ].map((sp) => (
              <g key={sp.x} transform={`translate(${sp.x}, ${420 + (1 - sp.h) * 35}) scale(${sp.h})`}>
                {/* Head silhouette */}
                <ellipse cx="0" cy="-68" rx="17" ry="21" fill="#8b6248" opacity="0.72" />
                {/* Shoulders & torso */}
                {sp.gown ? (
                  <path d="M-24,-34 Q0,-44 24,-34 L34,155 L-34,155 Z" fill={sp.suit} />
                ) : (
                  <>
                    <path d="M-38,-36 Q0,-48 38,-36 L44,155 L-44,155 Z" fill={sp.suit} />
                    {/* White tuxedo shirt V + bowtie */}
                    <polygon points="-12,-38 12,-38 0,14" fill={sp.shirt} opacity="0.78" />
                    <polygon points="-7,-34 0,-30 -7,-26" fill="#180709" />
                    <polygon points="7,-34 0,-30 7,-26" fill="#180709" />
                  </>
                )}
              </g>
            ))}
          </g>

          {/* VIP Brass Stanchions & Draped Crimson Velvet Ropes */}
          <g opacity="0.78">
            {[
              [40, 290],
              [290, 560],
              [1040, 1310],
              [1310, 1560],
            ].map(([x1, x2]) => (
              <path
                key={`${x1}-${x2}`}
                d={`M ${x1} 508 Q ${(x1! + x2!) / 2} 556 ${x2} 508`}
                fill="none"
                stroke="url(#velvetRope)"
                strokeWidth="12"
                strokeLinecap="round"
              />
            ))}
            {[40, 290, 560, 1040, 1310, 1560].map((px) => (
              <g key={px}>
                <rect x={px - 4} y="498" width="8" height="145" fill="url(#brassPost)" />
                <circle cx={px} cy="494" r="9" fill="url(#brassPost)" />
              </g>
            ))}
          </g>

          {/* Warm Overhead Theatrical Spotlight Wash */}
          <rect x="0" y="0" width="1600" height="900" fill="url(#salonAmberGlow)" />
        </svg>

        {/* Slatted Art Deco spotlight shafts */}
        <div className="salon-light-shafts" />

        {/* Theatrical full-room VFX overrides on big reveals (inspired by The Poker Saint) */}
        {drama === 'gold-beams' && <div className="salon-vfx-gold-beams" />}
        {drama === 'crimson-burst' && <div className="salon-vfx-crimson-lines" />}
      </div>
    );
  }

  return (
    <div className="bk-stage" aria-hidden>
      {/* 1930s Shanghai Art Deco Grand Entrance sunburst fan & stepped brass frame */}
      <svg
        className="deco-home-backdrop"
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="decoSunGlow" cx="50%" cy="10%" r="72%">
            <stop offset="0%" stopColor="#ffdfa0" stopOpacity="0.34" />
            <stop offset="40%" stopColor="#a64b22" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0d0304" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#decoSunGlow)" />
        {/* Architectural Art Deco Sunburst rays emanating from top-center */}
        <g transform="translate(800, 120)" stroke="#d9b057" strokeOpacity="0.16" strokeWidth="1.5" fill="none">
          {Array.from({ length: 19 }, (_, i) => {
            const deg = -90 + i * 10;
            const rad = ((deg + 90) * Math.PI) / 180;
            return <line key={i} x1="0" y1="0" x2={Math.cos(rad) * 1050} y2={Math.sin(rad) * 1050} />;
          })}
          <circle cx="0" cy="0" r="240" strokeOpacity="0.22" />
          <circle cx="0" cy="0" r="420" strokeOpacity="0.14" />
          <circle cx="0" cy="0" r="640" strokeOpacity="0.09" />
        </g>
        {/* Stepped Art Deco outer perimeter frame */}
        <rect x="24" y="24" width="1552" height="852" fill="none" stroke="#d9b057" strokeOpacity="0.18" strokeWidth="1.5" />
        <rect x="34" y="34" width="1532" height="832" fill="none" stroke="#d9b057" strokeOpacity="0.09" strokeWidth="1" />
      </svg>
      <div className={`bk-motif motif-${motif}`} />
    </div>
  );
}
