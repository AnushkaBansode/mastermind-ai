import { useId } from 'react';

export interface MastermindLogoProps {
  className?: string;
}

/**
 * Custom MASTERmind AI Emblem
 * Combines a symmetrical hexagonal digital-governance shield, twin neural
 * hemisphere arcs, a central AI resolution hub, and a civic support bridge
 * in electric blue, cyan, violet, and lavender gradients.
 * Uses React useId() so multiple logos on one page never share SVG gradient IDs.
 */
export function MastermindLogo({ className = 'h-10 w-10' }: MastermindLogoProps) {
  const uid = useId().replace(/:/g, '');
  const shieldFillId = `mm-shield-fill-${uid}`;
  const shieldStrokeId = `mm-shield-stroke-${uid}`;
  const neuralStrokeId = `mm-neural-stroke-${uid}`;
  const hubGlowId = `mm-hub-glow-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={shieldFillId} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16214A" />
          <stop offset="55%" stopColor="#0E1433" />
          <stop offset="100%" stopColor="#1B1542" />
        </linearGradient>

        <linearGradient id={shieldStrokeId} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="45%" stopColor="#3B82F6" />
          <stop offset="80%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>

        <linearGradient id={neuralStrokeId} x1="16" y1="15" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>

        <radialGradient id={hubGlowId} cx="32" cy="28" r="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#818CF8" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer symmetrical governance crest */}
      <path
        d="M29.5 6.1Q32 5 34.5 6.1L51.8 13.5Q54 14.5 54 17V33C54 45.2 44.5 52.8 34.2 57.8Q32 58.9 29.8 57.8C19.5 52.8 10 45.2 10 33V17Q10 14.5 12.2 13.5L29.5 6.1Z"
        fill={`url(#${shieldFillId})`}
        stroke={`url(#${shieldStrokeId})`}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Subtle inner precision border */}
      <path
        d="M32 9.2L49.8 16.8V32.7C49.8 42.8 41.8 49.4 32 54.3C22.2 49.4 14.2 42.8 14.2 32.7V16.8L32 9.2Z"
        stroke="#C4B5FD"
        strokeOpacity="0.22"
        strokeWidth="1"
      />

      {/* Ambient AI core glow */}
      <circle cx="32" cy="28" r="10" fill={`url(#${hubGlowId})`} />

      {/* Civic governance support & resolution bridge */}
      <path
        d="M19 39.5L32 48L45 39.5"
        stroke={`url(#${shieldStrokeId})`}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Symmetrical AI neural hemisphere contours */}
      <path
        d="M30 15.5C21.5 15.5 17 21.5 17 28C17 32.5 19.5 36.2 23.5 38"
        stroke={`url(#${neuralStrokeId})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M34 15.5C42.5 15.5 47 21.5 47 28C47 32.5 44.5 36.2 40.5 38"
        stroke={`url(#${neuralStrokeId})`}
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Symmetrical neural connectivity pathways & vertical resolution axis */}
      <path
        d="M32 15.5V48M32 28L21.5 20.5M32 28L42.5 20.5M32 28L17.5 29.5M32 28L46.5 29.5M32 28L23.5 38M32 28L40.5 38"
        stroke={`url(#${neuralStrokeId})`}
        strokeOpacity="0.85"
        strokeWidth="1.75"
        strokeLinecap="round"
      />

      {/* Outer citizen & intelligence nodes */}
      <circle cx="32" cy="15.5" r="2.3" fill="#38BDF8" />
      <circle cx="21.5" cy="20.5" r="2.1" fill="#38BDF8" />
      <circle cx="42.5" cy="20.5" r="2.1" fill="#818CF8" />
      <circle cx="17.5" cy="29.5" r="2.2" fill="#22D3EE" />
      <circle cx="46.5" cy="29.5" r="2.2" fill="#A78BFA" />
      <circle cx="23.5" cy="38" r="2.1" fill="#60A5FA" />
      <circle cx="40.5" cy="38" r="2.1" fill="#A78BFA" />
      <circle cx="32" cy="48" r="2.4" fill="#C4B5FD" />

      {/* Central AI decision & trust hub */}
      <circle cx="32" cy="28" r="4.6" fill={`url(#${shieldStrokeId})`} />
      <circle cx="32" cy="28" r="2" fill="#F5F3FF" />
    </svg>
  );
}

export interface MastermindBrandLockupProps {
  brandName?: string;
  subtitle?: string;
  size?: 'xs' | 'sm' | 'md' | 'hero';
  surface?: 'adaptive' | 'dark';
  showSubtitle?: boolean;
  hideText?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  xs: {
    gap: 'gap-2.5',
    logo: 'h-8 w-8 shrink-0',
    title: 'text-base font-extrabold tracking-[0.01em] leading-none',
    subtitle: 'mt-0.5 text-[10px] font-medium leading-snug',
  },
  sm: {
    gap: 'gap-3',
    logo: 'h-10 w-10 shrink-0',
    title: 'text-lg font-extrabold tracking-[0.01em] leading-none',
    subtitle: 'mt-1 text-[11px] font-medium leading-snug',
  },
  md: {
    gap: 'gap-3.5',
    logo: 'h-11 w-11 sm:h-12 sm:w-12 shrink-0',
    title: 'text-xl sm:text-[1.45rem] font-black tracking-[0.012em] leading-none',
    subtitle: 'mt-1 text-[11px] sm:text-xs font-medium tracking-wide leading-snug',
  },
  hero: {
    gap: 'gap-3.5 sm:gap-5',
    logo: 'h-12 w-12 sm:h-16 sm:w-16 lg:h-[4.5rem] lg:w-[4.5rem] shrink-0 drop-shadow-[0_6px_24px_rgba(56,189,248,0.4)]',
    title:
      'text-[1.95rem] sm:text-5xl lg:text-[3.75rem] xl:text-[4.25rem] font-black tracking-[-0.015em] leading-[1.06] drop-shadow-[0_6px_28px_rgba(56,189,248,0.38)]',
    subtitle: 'mt-1.5 text-xs sm:text-sm font-semibold tracking-wide leading-snug',
  },
} as const;

export function MastermindBrandLockup({
  brandName = 'MASTERmind AI',
  subtitle,
  size = 'md',
  surface = 'adaptive',
  showSubtitle = false,
  hideText = false,
  className = '',
}: MastermindBrandLockupProps) {
  const styles = SIZE_STYLES[size];
  const gradientClass =
    surface === 'dark' || size === 'hero' ? 'mm-brand-gradient-dark' : 'mm-brand-gradient';
  const subtitleClass =
    surface === 'dark'
      ? 'text-[#CBD5E1]/90'
      : 'text-slate-600 dark:text-[#D8DCEB]/85';
  const titleWrapClass = size === 'hero' ? '' : 'truncate';

  return (
    <div className={`inline-flex items-center ${styles.gap} ${className}`}>
      <MastermindLogo className={styles.logo} />
      {!hideText && (
        <div className="min-w-0">
          <span
            className={`block ${titleWrapClass} font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] ${gradientClass} ${styles.title}`}
          >
            {brandName}
          </span>
          {showSubtitle && subtitle && (
            <p className={`truncate ${styles.subtitle} ${subtitleClass}`}>{subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}
