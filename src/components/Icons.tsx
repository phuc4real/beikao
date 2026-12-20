import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, className = '', children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconArrowLeft(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </Svg>
  );
}

export function IconCopy(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="9" y="9" width="11" height="11" rx="1.5" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </Svg>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function IconCrown(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 18h18l-1.5-9-4.5 3.5L12 6l-3 6.5L4.5 9 3 18z" />
      <path d="M5 20.5h14" />
    </Svg>
  );
}

export function IconEye(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.6" />
    </Svg>
  );
}

export function IconChair(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7 4h10v7H7z" />
      <path d="M5 11h14v3H5z" />
      <path d="M7 14v6M17 14v6" />
    </Svg>
  );
}

export function IconCameraReset(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 11a8 8 0 1 1 2.2 5.5" />
      <path d="M4 5v6h6" />
    </Svg>
  );
}

export function IconCube3D(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
      <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
    </Svg>
  );
}

export function IconCards2D(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4" y="5" width="11" height="15" rx="1.5" />
      <path d="M15 7h3.5A1.5 1.5 0 0 1 20 8.5v11a1.5 1.5 0 0 1-1.5 1.5H9.5" />
      <path d="M9.5 10.5l1.6 2-1.6 2-1.6-2 1.6-2z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconVolumeOn(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 9.5h4l5-4v13l-5-4H4z" />
      <path d="M16.5 8.8a4.8 4.8 0 0 1 0 6.4" />
      <path d="M19.2 6.2a8.4 8.4 0 0 1 0 11.6" />
    </Svg>
  );
}

export function IconVolumeMusic(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3.5 9.5h3.5l4.5-3.8v12.6L7 14.5H3.5z" />
      <path d="M15.5 15V7.5l5-1.2V13.8" />
      <circle cx="14.2" cy="15.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19.2" cy="14.3" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconVolumeOff(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 9.5h4l5-4v13l-5-4H4z" />
      <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
    </Svg>
  );
}

export function IconSettings(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" />
      <circle cx="12" cy="12" r="6.8" strokeDasharray="3.2 2.4" />
    </Svg>
  );
}

export function IconHistory(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.2 2.2" />
    </Svg>
  );
}

export function IconPalette(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l8.5 9L12 21 3.5 12 12 3z" />
      <path d="M12 7.2l4.5 4.8L12 16.8 7.5 12 12 7.2z" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconSparkle(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l2 6.5L20.5 12 14 14.5 12 21l-2-6.5L3.5 12 10 9.5 12 3z" />
      <path d="M18.5 4.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6.6-1.9z" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconSlam(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 4v6" />
      <path d="M7.5 6.5l2 4.5M16.5 6.5l-2 4.5" />
      <path d="M4 15.5h16" />
      <path d="M6.5 19h11" />
      <path d="M9 12.5l3 2.5 3-2.5" />
    </Svg>
  );
}

export function IconBot(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3v3" />
      <circle cx="12" cy="2.5" r="1" fill="currentColor" stroke="none" />
      <rect x="4" y="6" width="16" height="12.5" rx="2.5" />
      <path d="M8.5 11.5l1.5-1.5 1.5 1.5M12.5 11.5l1.5-1.5 1.5 1.5" />
      <path d="M8.5 15.2h7" />
      <path d="M2 11v3M22 11v3" />
    </Svg>
  );
}

export function IconTrophy(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4.5a1.5 1.5 0 0 0-1.5 1.5c0 2 1.4 3.5 4 3.5" />
      <path d="M17 6h2.5A1.5 1.5 0 0 1 21 7.5c0 2-1.4 3.5-4 3.5" />
      <path d="M12 14v5M8.5 19.5h7" />
    </Svg>
  );
}

export function IconGift(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3.5" y="9" width="17" height="4" rx="1" />
      <path d="M5 13v7h14v-7" />
      <path d="M12 9v11" />
      <path d="M12 9c-1.8-3-5.2-3-5.2-.8C6.8 9 9.5 9 12 9zm0 0c1.8-3 5.2-3 5.2-.8C17.2 9 14.5 9 12 9z" />
    </Svg>
  );
}

export function IconChat(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 17H9l-4.5 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 4 5.5z" />
      <path d="M7.5 10.5h9M7.5 13.5h6" />
    </Svg>
  );
}

export function IconUsers(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <circle cx="16.5" cy="9.5" r="2.2" />
      <path d="M16 14.5a4.5 4.5 0 0 1 4.5 4.5" />
    </Svg>
  );
}

export function IconLock(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V7.8a4 4 0 0 1 8 0V11" />
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function IconShieldCheck(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.1-7.5 9.5-4.4-1.4-7.5-4.9-7.5-9.5V6L12 3z" />
      <path d="M8.8 12.2l2.2 2.3 4.5-4.7" />
    </Svg>
  );
}

export function IconCompass(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.5 8.5l-2.2 5.3-5.3 2.2 2.2-5.3 5.3-2.2z" />
    </Svg>
  );
}

export function IconKey(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="8" cy="12" r="4" />
      <path d="M12 12h9M18 12v3M21 12v2.2" />
    </Svg>
  );
}

export function IconScroll(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path d="M8 8.5h8M8 12h8M8 15.5h5" />
    </Svg>
  );
}

export function IconBolt(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M13 2.5L5.5 13h5.5l-1 8.5L18.5 11H13l0-8.5z" />
    </Svg>
  );
}

export function IconMask(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M3 8.5c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0v3.5c0 3.5-3.2 6-9 6s-9-2.5-9-6V8.5z" />
      <path d="M7.5 11.8l1.6-1 1.6 1M13.3 11.8l1.6-1 1.6 1" />
    </Svg>
  );
}

export function IconPlus(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function IconMinus(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 12h14" />
    </Svg>
  );
}
