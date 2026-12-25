import { useId } from 'react';

interface IconProps {
  className?: string;
}

/**
 * Custom capability icons for the six landing-page feature cards.
 * Each icon shares a consistent 32x32 viewBox, uniform stroke weight (1.85),
 * and a coordinated cyan -> electric-blue -> violet -> lavender gradient palette.
 */

export function MultilingualAccessIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const gradA = `mm-feat-lang-a-${uid}`;
  const gradB = `mm-feat-lang-b-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradA} x1="4" y1="5" x2="22" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="65%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <linearGradient id={gradB} x1="12" y1="12" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Primary speech tile */}
      <path
        d="M5 7.5C5 6.12 6.12 5 7.5 5H18.5C19.88 5 21 6.12 21 7.5V14.5C21 15.88 19.88 17 18.5 17H11.5L7.5 20.5V17C6.12 17 5 15.88 5 14.5V7.5Z"
        stroke={`url(#${gradA})`}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Abstract script lines inside primary bubble */}
      <path
        d="M8.75 9.5H17.25M8.75 12.75H14.5"
        stroke="#7DD3FC"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {/* Secondary interconnected speech tile */}
      <path
        d="M14 20.5V22.5C14 23.88 15.12 25 16.5 25H21.25L24.75 27.5V25H25.5C26.88 25 28 23.88 28 22.5V15.5C28 14.12 26.88 13 25.5 13H24"
        stroke={`url(#${gradB})`}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Multilingual wave bars */}
      <path
        d="M17.75 18.25H24.25M19.5 21.25H24.25"
        stroke="#C4B5FD"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IntelligentClassificationIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const grad = `mm-feat-brain-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={grad} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      {/* Left & right symmetrical cerebral hemispheres */}
      <path
        d="M14.5 7.25C10.75 7.25 8.25 9.75 8.25 13C6.85 13.75 6 15.2 6 16.9C6 19.35 7.9 21.25 10.3 21.45C11.1 23.25 12.65 24.45 14.5 24.65"
        stroke={`url(#${grad})`}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 7.25C21.25 7.25 23.75 9.75 23.75 13C25.15 13.75 26 15.2 26 16.9C26 19.35 24.1 21.25 21.7 21.45C20.9 23.25 19.35 24.45 17.5 24.65"
        stroke={`url(#${grad})`}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Central neural axis & synapse links */}
      <path
        d="M16 7.5V24.5M16 14.75L11 11.75M16 14.75L21 11.75M16 18.25L10.75 18.25M16 18.25L21.25 18.25"
        stroke={`url(#${grad})`}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      {/* Synapse nodes */}
      <circle cx="11" cy="11.75" r="1.45" fill="#38BDF8" />
      <circle cx="21" cy="11.75" r="1.45" fill="#A78BFA" />
      <circle cx="16" cy="15.5" r="2.1" fill="#22D3EE" />
      {/* Classification output bar */}
      <path d="M11 27.5H21" stroke="#C4B5FD" strokeWidth="1.85" strokeLinecap="round" />
    </svg>
  );
}

export function TransparentTrackingIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const grad = `mm-feat-track-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={grad} x1="6" y1="5" x2="26" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Stepped vertical progress trail */}
      <path
        d="M9.5 9.5V22.5M13.5 9.5H25M13.5 16H22.5M13.5 22.5H25"
        stroke={`url(#${grad})`}
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      {/* Completed milestone nodes */}
      <circle cx="9.5" cy="9.5" r="2.6" fill="#0E1538" stroke="#22D3EE" strokeWidth="1.85" />
      <circle cx="9.5" cy="16" r="2.6" fill="#0E1538" stroke="#60A5FA" strokeWidth="1.85" />
      {/* Active live status target beacon */}
      <circle cx="9.5" cy="22.5" r="3" fill="#818CF8" fillOpacity="0.28" stroke="#C4B5FD" strokeWidth="1.85" />
      <circle cx="9.5" cy="22.5" r="1.25" fill="#F5F3FF" />
      {/* Endpoint verification pin */}
      <path
        d="M23.5 13.75L25.25 15.5L28 12.25"
        stroke="#22D3EE"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MultiAgentCoordinationIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const grad = `mm-feat-agents-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={grad} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Inter-agent mesh links */}
      <path
        d="M16 6.75L24.5 11.75V20.25L16 25.25L7.5 20.25V11.75L16 6.75Z"
        stroke={`url(#${grad})`}
        strokeOpacity="0.72"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M16 16L16 6.75M16 16L24.5 20.25M16 16L7.5 20.25"
        stroke={`url(#${grad})`}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {/* Peripheral specialised agent nodes */}
      <circle cx="16" cy="6.75" r="2.25" fill="#0E1538" stroke="#22D3EE" strokeWidth="1.85" />
      <circle cx="24.5" cy="11.75" r="1.9" fill="#0E1538" stroke="#60A5FA" strokeWidth="1.75" />
      <circle cx="24.5" cy="20.25" r="2.25" fill="#0E1538" stroke="#A78BFA" strokeWidth="1.85" />
      <circle cx="16" cy="25.25" r="1.9" fill="#0E1538" stroke="#818CF8" strokeWidth="1.75" />
      <circle cx="7.5" cy="20.25" r="2.25" fill="#0E1538" stroke="#38BDF8" strokeWidth="1.85" />
      <circle cx="7.5" cy="11.75" r="1.9" fill="#0E1538" stroke="#7DD3FC" strokeWidth="1.75" />
      {/* Central orchestrator hub */}
      <circle cx="16" cy="16" r="3.4" fill={`url(#${grad})`} />
      <circle cx="16" cy="16" r="1.35" fill="#F5F3FF" />
    </svg>
  );
}

export function HumanOversightShieldIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const grad = `mm-feat-shield-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={grad} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="50%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Accountable governance shield */}
      <path
        d="M16 4.75L25.5 8.5V15.25C25.5 21.35 21.35 25.4 16 27.5C10.65 25.4 6.5 21.35 6.5 15.25V8.5L16 4.75Z"
        stroke={`url(#${grad})`}
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Human reviewer approval crest & checkmark */}
      <circle cx="16" cy="11.25" r="2.1" stroke="#7DD3FC" strokeWidth="1.65" />
      <path
        d="M11.75 18.25L14.65 21.15L20.75 15.05"
        stroke={`url(#${grad})`}
        strokeWidth="2.05"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ProactiveSlaClockIcon({ className = 'h-7 w-7' }: IconProps) {
  const uid = useId().replace(/:/g, '');
  const grad = `mm-feat-sla-${uid}`;

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={grad} x1="5" y1="6" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="55%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      {/* Precision deadline clock arc */}
      <path
        d="M25.25 16.5C25.25 21.75 21 26 15.75 26C10.5 26 6.25 21.75 6.25 16.5C6.25 11.25 10.5 7 15.75 7C17.2 7 18.58 7.32 19.8 7.9"
        stroke={`url(#${grad})`}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* Clock hands */}
      <path
        d="M15.75 11.25V16.75L19.5 19"
        stroke="#7DD3FC"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Top-right escalation alert indicator */}
      <circle cx="24" cy="8.5" r="4.25" fill="#0E1538" stroke="#C4B5FD" strokeWidth="1.65" />
      <path d="M24 6.75V8.75" stroke="#22D3EE" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="24" cy="10.45" r="0.75" fill="#C4B5FD" />
    </svg>
  );
}
