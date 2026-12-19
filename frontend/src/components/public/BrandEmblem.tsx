/**
 * Clean geometric brand emblem for MASTERmind AI.
 * Intentionally avoids any government crest, national emblem, or official agency seal.
 */
export function BrandEmblem({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M20 2.5L35 11.2V28.8L20 37.5L5 28.8V11.2L20 2.5Z"
        fill="#0B1F3A"
        stroke="#0F766E"
        strokeWidth="1.75"
      />
      <path
        d="M12.5 26.5V14.5L20 21.5L27.5 14.5V26.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="12" r="2.2" fill="#2DD4BF" />
      <path
        d="M14 29H26"
        stroke="#2DD4BF"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
