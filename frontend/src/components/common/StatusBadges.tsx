import { useEffect, useState } from 'react';
import { AlertTriangle, Bot, Info, ShieldAlert, Sparkles } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { checkBackendHealth, isDemoPreviewEnabled } from '../../services/apiClient';
import type { GrievanceStatus, RiskBand } from '../../types/grievance';

export function ChessEmblem({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="mm-crest-bg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#171B3D" />
          <stop offset="100%" stopColor="#0B1026" />
        </linearGradient>
        <linearGradient id="mm-knight-stroke" x1="12" y1="9" x2="28" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F3FF" />
          <stop offset="65%" stopColor="#D8DCEB" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill="url(#mm-crest-bg)"
        stroke="#A78BFA"
        strokeOpacity="0.45"
        strokeWidth="1.25"
      />
      {/* Chess knight silhouette */}
      <path
        d="M12.5 30.5H27.5M14 27.2H26L24.5 21.3C25.8 19.6 26.6 17.3 26.5 14.9C26.4 11.9 24.3 9.7 21.3 9.2L19.8 7.5L17.8 9.5C15.1 10.2 13.1 12.5 12.6 15.2L16.7 15.8L14.8 19.1L17.1 20.1L14 27.2Z"
        stroke="url(#mm-knight-stroke)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="21.2" cy="13" r="1.1" fill="#A78BFA" />
      {/* Subtle constellation guide dots + four-point celestial star */}
      <circle cx="9.2" cy="10.5" r="0.9" fill="#D8DCEB" fillOpacity="0.65" />
      <circle cx="11.8" cy="7.8" r="0.7" fill="#818CF8" fillOpacity="0.8" />
      <path
        d="M30.5 7.5L31.1 9.4L33 10L31.1 10.6L30.5 12.5L29.9 10.6L28 10L29.9 9.4L30.5 7.5Z"
        fill="#A78BFA"
      />
    </svg>
  );
}

const STATUS_STYLES: Record<GrievanceStatus, string> = {
  DRAFT:
    'bg-[#D8DCEB]/60 text-[#171B3D] border-[#818CF8]/30 dark:bg-[#171B3D] dark:text-[#D8DCEB] dark:border-[#A78BFA]/25',
  SUBMITTED:
    'bg-indigo-50 text-[#171B3D] border-[#818CF8]/45 dark:bg-[#1E2554] dark:text-[#D8DCEB] dark:border-[#818CF8]/45',
  TRIAGED:
    'bg-[#F5F3FF] text-[#4C1D95] border-[#A78BFA]/60 dark:bg-[#291F57] dark:text-[#E9D5FF] dark:border-[#A78BFA]/50',
  ASSIGNED:
    'bg-indigo-100/70 text-[#171B3D] border-[#818CF8]/50 dark:bg-[#1B2552] dark:text-[#C7D2FE] dark:border-[#818CF8]/45',
  IN_PROGRESS:
    'bg-[#EEF2FF] text-[#1E1B4B] border-[#818CF8]/60 dark:bg-[#1D285E] dark:text-[#E0E7FF] dark:border-[#818CF8]/55',
  WAITING_FOR_CITIZEN:
    'bg-amber-50 text-amber-900 border-amber-300/80 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-600/50',
  HUMAN_REVIEW:
    'bg-rose-50 text-rose-900 border-rose-300/90 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-500/50',
  RESOLVED:
    'bg-emerald-50 text-emerald-900 border-emerald-300/80 dark:bg-emerald-950/55 dark:text-emerald-200 dark:border-emerald-600/50',
  CLOSED:
    'bg-slate-200/80 text-[#0B1026] border-slate-300 dark:bg-slate-800/80 dark:text-[#D8DCEB] dark:border-slate-700',
};

export function StatusChip({ status }: { status: GrievanceStatus }) {
  const { t } = useLanguage();
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${STATUS_STYLES[status]}`}
    >
      {t.statuses[status]}
    </span>
  );
}

const RISK_STYLES: Record<RiskBand, string> = {
  LOW: 'bg-emerald-50 text-emerald-900 border-emerald-300/80 dark:bg-emerald-950/55 dark:text-emerald-200 dark:border-emerald-600/50',
  MEDIUM:
    'bg-amber-50 text-amber-900 border-amber-300/80 dark:bg-amber-950/55 dark:text-amber-200 dark:border-amber-600/50',
  HIGH: 'bg-orange-50 text-orange-900 border-orange-300/80 dark:bg-orange-950/55 dark:text-orange-200 dark:border-orange-500/50',
  CRITICAL:
    'bg-rose-50 text-rose-900 border-rose-400/80 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-500/60',
};

export function RiskBadge({ band }: { band: RiskBand }) {
  const { t } = useLanguage();
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${RISK_STYLES[band]}`}
    >
      {band === 'CRITICAL' || band === 'HIGH' ? (
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : null}
      {t.riskBands[band]}
    </span>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const { t } = useLanguage();
  const pct = Math.round(confidence * 100);
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#818CF8]/35 bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-medium text-[#171B3D] dark:border-[#A78BFA]/30 dark:bg-[#171B3D] dark:text-[#D8DCEB]">
      {t.common.confidence}: <strong className="font-semibold text-[#171B3D] dark:text-[#A78BFA]">{pct}%</strong>
    </span>
  );
}

export function AiRecommendationTag() {
  const { t } = useLanguage();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#A78BFA]/45 bg-[#F5F3FF] px-2.5 py-1 text-xs font-medium text-[#4C1D95] dark:border-[#A78BFA]/40 dark:bg-[#231C4D] dark:text-[#E9D5FF]">
      <Bot className="h-3.5 w-3.5 shrink-0 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
      <span>{t.banners.aiRecommendationDisclaimer}</span>
    </span>
  );
}

export function SensitiveLockBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/70 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/65 dark:text-rose-200">
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DemoNoticeBanner() {
  const { t } = useLanguage();
  const previewConfigured = isDemoPreviewEnabled();
  const [backendConnected, setBackendConnected] = useState(!previewConfigured);

  useEffect(() => {
    if (!previewConfigured) return;
    let active = true;
    void checkBackendHealth().then((healthy) => {
      if (active && healthy) {
        setBackendConnected(true);
      }
    });
    return () => {
      active = false;
    };
  }, [previewConfigured]);

  if (!previewConfigured || backendConnected) {
    return null;
  }

  return (
    <div
      role="status"
      className="midnights-card mb-6 flex items-start gap-3 rounded-xl px-4 py-3 text-sm"
    >
      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#A78BFA]/15 text-[#5B21B6] dark:bg-[#A78BFA]/20 dark:text-[#A78BFA]">
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.banners.demoPreviewTitle}
          </p>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#4C1D95] dark:text-[#D8DCEB]">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            Preview
          </span>
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-[#171B3D]/80 dark:text-[#D8DCEB]/85">
          {t.banners.demoPreviewBody}
        </p>
      </div>
    </div>
  );
}
