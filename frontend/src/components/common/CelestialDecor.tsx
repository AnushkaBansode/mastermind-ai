import type { ReactNode } from 'react';

/**
 * Four-point diamond sparkle SVG used sparingly for headings, dividers, and decorative accents.
 */
export function DiamondStar({
  className = 'h-3.5 w-3.5 text-[#818CF8] dark:text-[#A78BFA]',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2L13.9 9.1L21 11L13.9 12.9L12 20L10.1 12.9L3 11L10.1 9.1L12 2Z" />
    </svg>
  );
}

/**
 * Global fixed 3-layer celestial sky overlay:
 *  1) Deep field of tiny pinpoint stars (.starfield-deep)
 *  2) Midground lavender/silver stars + soft glows (.starfield-mid)
 *  3) Foreground SVG constellations, brighter pinpoint stars, and gently twinkling 4-point sparkles
 * Distributed across the full viewport while remaining pointer-events-none and non-distracting.
 */
export function CelestialSkyOverlay() {
  const foregroundSparkles = [
    { cx: 142, cy: 84, size: 11, color: '#A78BFA', opacity: 0.8, delay: '0s', cls: 'mm-twinkle-slow' },
    { cx: 418, cy: 52, size: 7, color: '#F5F3FF', opacity: 0.72, delay: '1.8s', cls: 'mm-twinkle-slower' },
    { cx: 690, cy: 110, size: 8, color: '#D8DCEB', opacity: 0.65, delay: '3.2s', cls: 'mm-twinkle-slow' },
    { cx: 992, cy: 64, size: 9, color: '#A78BFA', opacity: 0.78, delay: '0.9s', cls: 'mm-twinkle-slower' },
    { cx: 1326, cy: 96, size: 12, color: '#F5F3FF', opacity: 0.85, delay: '2.4s', cls: 'mm-twinkle-slow' },
    { cx: 56, cy: 280, size: 8, color: '#818CF8', opacity: 0.72, delay: '1.1s', cls: 'mm-twinkle-slower' },
    { cx: 1388, cy: 310, size: 9, color: '#A78BFA', opacity: 0.75, delay: '3.9s', cls: 'mm-twinkle-slow' },
    { cx: 94, cy: 495, size: 10, color: '#F5F3FF', opacity: 0.74, delay: '2.1s', cls: 'mm-twinkle-slow' },
    { cx: 1344, cy: 520, size: 11, color: '#A78BFA', opacity: 0.82, delay: '0.5s', cls: 'mm-twinkle-slower' },
    { cx: 248, cy: 760, size: 9, color: '#D8DCEB', opacity: 0.7, delay: '4.4s', cls: 'mm-twinkle-slow' },
    { cx: 540, cy: 836, size: 7, color: '#A78BFA', opacity: 0.68, delay: '1.5s', cls: 'mm-twinkle-slower' },
    { cx: 884, cy: 814, size: 10, color: '#F5F3FF', opacity: 0.75, delay: '2.9s', cls: 'mm-twinkle-slow' },
    { cx: 1228, cy: 780, size: 12, color: '#A78BFA', opacity: 0.84, delay: '0.7s', cls: 'mm-twinkle-slower' },
    { cx: 1404, cy: 720, size: 7, color: '#818CF8', opacity: 0.68, delay: '3.6s', cls: 'mm-twinkle-slow' },
    { cx: 46, cy: 812, size: 8, color: '#A78BFA', opacity: 0.76, delay: '2.7s', cls: 'mm-twinkle-slower' },
  ];

  const glowStars = [
    { cx: 142, cy: 84, r: 16, color: '#A78BFA' },
    { cx: 1326, cy: 96, r: 18, color: '#818CF8' },
    { cx: 94, cy: 495, r: 14, color: '#A78BFA' },
    { cx: 1344, cy: 520, r: 16, color: '#A78BFA' },
    { cx: 1228, cy: 780, r: 18, color: '#818CF8' },
    { cx: 248, cy: 760, r: 15, color: '#A78BFA' },
  ];

  const scatteredBrightDots = [
    { cx: 48, cy: 44, r: 1.4, fill: '#F5F3FF', op: 0.75 },
    { cx: 294, cy: 132, r: 1.7, fill: '#A78BFA', op: 0.7 },
    { cx: 530, cy: 92, r: 1.3, fill: '#D8DCEB', op: 0.65 },
    { cx: 836, cy: 48, r: 1.6, fill: '#F5F3FF', op: 0.75 },
    { cx: 1120, cy: 118, r: 1.5, fill: '#818CF8', op: 0.7 },
    { cx: 1256, cy: 174, r: 1.4, fill: '#D8DCEB', op: 0.68 },
    { cx: 36, cy: 192, r: 1.5, fill: '#A78BFA', op: 0.72 },
    { cx: 188, cy: 244, r: 1.2, fill: '#F5F3FF', op: 0.6 },
    { cx: 1398, cy: 204, r: 1.6, fill: '#F5F3FF', op: 0.75 },
    { cx: 66, cy: 382, r: 1.6, fill: '#D8DCEB', op: 0.72 },
    { cx: 128, cy: 430, r: 1.3, fill: '#A78BFA', op: 0.65 },
    { cx: 1372, cy: 422, r: 1.5, fill: '#F5F3FF', op: 0.74 },
    { cx: 1316, cy: 468, r: 1.2, fill: '#818CF8', op: 0.68 },
    { cx: 74, cy: 618, r: 1.7, fill: '#A78BFA', op: 0.74 },
    { cx: 162, cy: 668, r: 1.3, fill: '#F5F3FF', op: 0.64 },
    { cx: 1368, cy: 626, r: 1.5, fill: '#D8DCEB', op: 0.72 },
    { cx: 1296, cy: 678, r: 1.3, fill: '#A78BFA', op: 0.68 },
    { cx: 372, cy: 856, r: 1.5, fill: '#F5F3FF', op: 0.68 },
    { cx: 698, cy: 874, r: 1.4, fill: '#818CF8', op: 0.68 },
    { cx: 1052, cy: 854, r: 1.6, fill: '#A78BFA', op: 0.72 },
    { cx: 1384, cy: 858, r: 1.4, fill: '#F5F3FF', op: 0.72 },
  ];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Layer 1: Deep dense background stars */}
      <div className="starfield-deep mm-ambient-drift absolute -inset-4 opacity-95" />

      {/* Layer 2: Midground lavender & silver stars */}
      <div className="starfield-mid mm-twinkle-mid-layer absolute -inset-4 opacity-90" />

      {/* Layer 3: Foreground sparkles, subtle constellations & lavender glow halos */}
      <svg
        className="absolute inset-0 h-full w-full opacity-55 dark:opacity-95"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id="mm-star-bloom-lav" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#818CF8" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="mm-star-bloom-peri" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#818CF8" stopOpacity="0.3" />
            <stop offset="55%" stopColor="#A78BFA" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#818CF8" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle lavender ambient star blooms */}
        {glowStars.map((g, i) => (
          <circle
            key={`glow-${i}`}
            cx={g.cx}
            cy={g.cy}
            r={g.r}
            fill={g.color === '#A78BFA' ? 'url(#mm-star-bloom-lav)' : 'url(#mm-star-bloom-peri)'}
          />
        ))}

        {/* 5 subtle constellation patterns distributed around the frame */}
        <g stroke="#A78BFA" strokeOpacity="0.24" strokeWidth="0.9" strokeDasharray="2 3">
          {/* Top-left */}
          <path d="M72 118L142 84L224 128L294 92" />
          {/* Top-right */}
          <path d="M1146 98L1232 138L1326 96L1384 152" />
          {/* Mid-left */}
          <path d="M44 452L94 495L62 558L128 602" />
          {/* Mid-right */}
          <path d="M1384 468L1344 520L1372 588L1296 624" />
          {/* Bottom-right */}
          <path d="M1132 812L1228 780L1314 824L1384 774" />
        </g>

        {/* Constellation anchor dots */}
        {[
          [72, 118],
          [224, 128],
          [1146, 98],
          [1232, 138],
          [1384, 152],
          [44, 452],
          [62, 558],
          [128, 602],
          [1384, 468],
          [1372, 588],
          [1296, 624],
          [1132, 812],
          [1314, 824],
          [1384, 774],
        ].map(([x, y], i) => (
          <circle key={`anchor-${i}`} cx={x} cy={y} r="1.5" fill="#D8DCEB" fillOpacity="0.6" />
        ))}

        {/* Brighter pinpoint foreground stars */}
        {scatteredBrightDots.map((dot, i) => (
          <circle
            key={`dot-${i}`}
            cx={dot.cx}
            cy={dot.cy}
            r={dot.r}
            fill={dot.fill}
            fillOpacity={dot.op}
          />
        ))}

        {/* Twinkling four-point diamond sparkles */}
        {foregroundSparkles.map((s, i) => {
          const arm = s.size;
          const inner = s.size * 0.22;
          const d = `M${s.cx} ${s.cy - arm}L${s.cx + inner} ${s.cy - inner}L${s.cx + arm} ${s.cy}L${s.cx + inner} ${s.cy + inner}L${s.cx} ${s.cy + arm}L${s.cx - inner} ${s.cy + inner}L${s.cx - arm} ${s.cy}L${s.cx - inner} ${s.cy - inner}Z`;
          return (
            <g key={`sparkle-${i}`} className={s.cls} style={{ animationDelay: s.delay }}>
              <path d={d} fill={s.color} fillOpacity={s.opacity} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Corner constellation accent placed strictly inside decorative hero corners (never behind text).
 */
export function HeroConstellationCorner() {
  return (
    <svg
      viewBox="0 0 220 112"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-2 top-2 h-28 w-52 opacity-75 dark:opacity-95"
    >
      <path
        d="M26 74L76 42L126 62L168 24L202 44"
        stroke="#A78BFA"
        strokeOpacity="0.34"
        strokeWidth="0.95"
        strokeDasharray="2 3"
      />
      <circle cx="26" cy="74" r="1.6" fill="#818CF8" fillOpacity="0.7" />
      <circle cx="76" cy="42" r="2" fill="#A78BFA" fillOpacity="0.82" />
      <circle cx="126" cy="62" r="1.6" fill="#D8DCEB" fillOpacity="0.75" />
      <circle cx="202" cy="44" r="1.4" fill="#F5F3FF" fillOpacity="0.75" />
      <circle cx="52" cy="24" r="1.2" fill="#D8DCEB" fillOpacity="0.6" />
      <circle cx="152" cy="88" r="1.3" fill="#A78BFA" fillOpacity="0.65" />
      <g className="mm-twinkle-slow">
        <path
          d="M168 14L170 22L178 24L170 26L168 34L166 26L158 24L166 22L168 14Z"
          fill="#A78BFA"
          fillOpacity="0.92"
        />
      </g>
      <g className="mm-twinkle-slower" style={{ animationDelay: '2s' }}>
        <path
          d="M108 16L109.2 20.8L114 22L109.2 23.2L108 28L106.8 23.2L102 22L106.8 20.8L108 16Z"
          fill="#F5F3FF"
          fillOpacity="0.8"
        />
      </g>
      <path
        d="M192 72L193 76L197 77L193 78L192 82L191 78L187 77L191 76L192 72Z"
        fill="#818CF8"
        fillOpacity="0.75"
      />
    </svg>
  );
}

/**
 * Delicate star-pair accent beside major headings.
 */
export function HeadingStarAccent({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 select-none ${className}`} aria-hidden="true">
      <DiamondStar className="h-3.5 w-3.5 text-[#818CF8] transition-transform duration-200 group-hover:scale-110 dark:text-[#A78BFA]" />
      <DiamondStar className="h-2.5 w-2.5 text-[#A78BFA]/85 dark:text-[#D8DCEB]/85" />
    </span>
  );
}

/**
 * Refined section divider with a trio of graduated four-point diamond stars.
 */
export function SectionSparkleDivider({ label }: { label?: string }) {
  return (
    <div className="my-2 flex items-center gap-3" aria-hidden={label ? undefined : true}>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#818CF8]/40 to-[#A78BFA]/55 dark:via-[#A78BFA]/35 dark:to-[#A78BFA]/55" />
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#171B3D]/65 dark:text-[#D8DCEB]/75">
        <DiamondStar className="h-2 w-2 text-[#A78BFA]/75 dark:text-[#D8DCEB]/70" />
        <DiamondStar className="h-3.5 w-3.5 text-[#818CF8] dark:text-[#A78BFA]" />
        <DiamondStar className="h-2 w-2 text-[#A78BFA]/75 dark:text-[#D8DCEB]/70" />
        {label ? <span className="ml-1">{label}</span> : null}
      </div>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#818CF8]/40 to-[#A78BFA]/55 dark:via-[#A78BFA]/35 dark:to-[#A78BFA]/55" />
    </div>
  );
}

/**
 * Consistent empty state with delicate constellation motif.
 */
export function CelestialEmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="midnights-card flex flex-col items-center justify-center rounded-2xl px-6 py-8 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#A78BFA]/40 bg-[#A78BFA]/12">
        <div className="flex items-center gap-1">
          <DiamondStar className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" />
          <DiamondStar className="h-2.5 w-2.5 text-[#A78BFA]/85 dark:text-[#D8DCEB]/85" />
        </div>
      </div>
      <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#171B3D]/75 dark:text-[#D8DCEB]/80">
          {description}
        </p>
      ) : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}
