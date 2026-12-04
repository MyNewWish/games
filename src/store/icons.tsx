import type { ReactNode } from 'react';

/** Line icons from the approved design (24×24 grid, stroked with the text colour). */
function Icon({
  size,
  strokeWidth = 2,
  className,
  children,
}: {
  size: number;
  strokeWidth?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

type IconProps = { size?: number; className?: string };

export const BackIcon = ({ size = 20 }: IconProps) => (
  <Icon size={size}>
    <path d="m15 18-6-6 6-6" />
  </Icon>
);

export const RestartIcon = ({ size = 18 }: IconProps) => (
  <Icon size={size}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Icon>
);

export const AboutIcon = ({ size = 18 }: IconProps) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
);

export const FullscreenIcon = ({ size = 18 }: IconProps) => (
  <Icon size={size}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </Icon>
);

export const ExitFullscreenIcon = ({ size = 18 }: IconProps) => (
  <Icon size={size}>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </Icon>
);

export const CloseIcon = ({ size = 20 }: IconProps) => (
  <Icon size={size}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);

export const SearchIcon = ({ size = 18 }: IconProps) => (
  <Icon size={size}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icon>
);

export const NoResultsIcon = ({ size = 40, className }: IconProps) => (
  <Icon size={size} strokeWidth={1.8} {...(className ? { className } : {})}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5M8.5 11h5" />
  </Icon>
);

export const PadIcon = ({
  size = 18,
  className,
  strokeWidth = 2.2,
}: IconProps & { strokeWidth?: number }) => (
  <Icon
    size={size}
    strokeWidth={strokeWidth}
    {...(className ? { className } : {})}
  >
    <rect x="3" y="7" width="18" height="11" rx="4" />
    <path d="M8 11v3M6.5 12.5h3" />
  </Icon>
);

/** Phone with a turning arrow (drawn on a 48×48 grid). */
export const RotateIcon = ({ size = 72 }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="15" y="6" width="18" height="30" rx="3" />
    <path d="M22 31h4" />
    <path d="M38 22a14 14 0 0 1-6 14" />
    <path d="M32 32v4h4" />
  </svg>
);
