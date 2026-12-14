/**
 * Conjunto de iconos SVG (trazo de 24 px) usados en la interfaz.
 * Se definen a mano para no añadir dependencias ni cargar fuentes externas.
 */
import type { ReactNode } from 'react';

export type IconName =
  | 'play'
  | 'pause'
  | 'step'
  | 'reset'
  | 'fastForward'
  | 'settings'
  | 'chart'
  | 'download'
  | 'camera'
  | 'expand'
  | 'close'
  | 'warning'
  | 'info'
  | 'gauge'
  | 'clock'
  | 'box'
  | 'factory'
  | 'chevronRight'
  | 'chevronLeft'
  | 'chevronDown'
  | 'check'
  | 'x'
  | 'activity'
  | 'layers'
  | 'cpu'
  | 'wrench'
  | 'power'
  | 'list'
  | 'grid'
  | 'flask';

const PATHS: Record<IconName, ReactNode> = {
  play: <polygon points="6 4 20 12 6 20" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="7" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  step: (
    <>
      <polygon points="5 4 16 12 5 20" fill="currentColor" stroke="none" />
      <rect x="18" y="4" width="2.5" height="16" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  reset: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <polyline points="3 4 3 10 9 10" />
    </>
  ),
  fastForward: (
    <>
      <polygon points="3 4 12 12 3 20" fill="currentColor" stroke="none" />
      <polygon points="11 4 20 12 11 20" fill="currentColor" stroke="none" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.2" />
      <circle cx="8" cy="17" r="2.2" />
    </>
  ),
  chart: (
    <>
      <line x1="4" y1="20" x2="20" y2="20" />
      <rect x="6" y="11" width="3" height="6" rx="0.6" />
      <rect x="11" y="7" width="3" height="10" rx="0.6" />
      <rect x="16" y="13" width="3" height="4" rx="0.6" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v11" />
      <polyline points="7.5 10 12 14.5 16.5 10" />
      <path d="M4 18v2h16v-2" />
    </>
  ),
  camera: (
    <>
      <path d="M3 8h3l1.6-2.4h8.8L18 8h3v11H3z" />
      <circle cx="12" cy="13" r="3.4" />
    </>
  ),
  expand: (
    <>
      <polyline points="4 9 4 4 9 4" />
      <polyline points="15 4 20 4 20 9" />
      <polyline points="20 15 20 20 15 20" />
      <polyline points="9 20 4 20 4 15" />
    </>
  ),
  close: (
    <>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4l9 16H3z" />
      <line x1="12" y1="10" x2="12" y2="14" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="11" x2="12" y2="16.5" />
      <circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 17a9 9 0 1 1 16 0" />
      <line x1="12" y1="17" x2="16" y2="10.5" />
      <circle cx="12" cy="17" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 16 14.5" />
    </>
  ),
  box: (
    <>
      <path d="M12 3l8 4.4v9.2L12 21l-8-4.4V7.4z" />
      <polyline points="4 7.4 12 12 20 7.4" />
      <line x1="12" y1="12" x2="12" y2="21" />
    </>
  ),
  factory: (
    <>
      <path d="M3 20V10l5 3V10l5 3V7l8 4v9z" />
      <line x1="3" y1="20" x2="21" y2="20" />
      <line x1="7" y1="4" x2="7" y2="7" />
    </>
  ),
  chevronRight: <polyline points="9 5 16 12 9 19" />,
  chevronLeft: <polyline points="15 5 8 12 15 19" />,
  chevronDown: <polyline points="5 9 12 16 19 9" />,
  check: <polyline points="4.5 12.5 9.5 17.5 19.5 6.5" />,
  x: (
    <>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  activity: <polyline points="3 13 7.5 13 10 6 14 19 16.5 13 21 13" />,
  layers: (
    <>
      <polygon points="12 3 21 8 12 13 3 8" />
      <polyline points="3 13 12 18 21 13" />
    </>
  ),
  cpu: (
    <>
      <rect x="7" y="7" width="10" height="10" rx="1.5" />
      <line x1="10" y1="3" x2="10" y2="7" />
      <line x1="14" y1="3" x2="14" y2="7" />
      <line x1="10" y1="17" x2="10" y2="21" />
      <line x1="14" y1="17" x2="14" y2="21" />
      <line x1="3" y1="10" x2="7" y2="10" />
      <line x1="3" y1="14" x2="7" y2="14" />
      <line x1="17" y1="10" x2="21" y2="10" />
      <line x1="17" y1="14" x2="21" y2="14" />
    </>
  ),
  wrench: (
    <>
      <path d="M14.5 6a4 4 0 1 0 5.2 5.2L21 21H3l9.2-9.2A4 4 0 0 1 14.5 6z" />
      <circle cx="7" cy="17.5" r="1.2" />
    </>
  ),
  power: (
    <>
      <path d="M12 3v9" />
      <path d="M6.5 6.5a8 8 0 1 0 11 0" />
    </>
  ),
  list: (
    <>
      <line x1="8" y1="6" x2="20" y2="6" />
      <line x1="8" y1="12" x2="20" y2="12" />
      <line x1="8" y1="18" x2="20" y2="18" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  flask: (
    <>
      <path d="M9 3h6" />
      <path d="M10 3v5.2L4.8 18a2 2 0 0 0 1.8 3h10.8a2 2 0 0 0 1.8-3L14 8.2V3" />
      <line x1="7.5" y1="14" x2="16.5" y2="14" />
    </>
  ),
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 16, className, strokeWidth = 1.7 }: IconProps) {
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
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
