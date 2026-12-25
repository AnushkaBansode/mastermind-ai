import type { ReactNode } from 'react';

export type KpiTone = 'default' | 'lavender' | 'emerald' | 'amber' | 'rose' | 'sky';

const TONE_MAP: Record<KpiTone, { border: string; iconBg: string; valueText: string }> = {
  default: {
    border: 'border-indigo-200/70 dark:border-violet-400/20',
    iconBg: 'bg-indigo-100/80 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-200',
    valueText: 'text-[#0B1026] dark:text-[#F5F3FF]',
  },
  lavender: {
    border: 'border-violet-300/70 dark:border-violet-400/35',
    iconBg: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200',
    valueText: 'text-violet-700 dark:text-violet-300',
  },
  emerald: {
    border: 'border-emerald-300/60 dark:border-emerald-400/30',
    iconBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    valueText: 'text-emerald-700 dark:text-emerald-300',
  },
  amber: {
    border: 'border-amber-300/65 dark:border-amber-400/30',
    iconBg: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
    valueText: 'text-amber-700 dark:text-amber-300',
  },
  rose: {
    border: 'border-rose-300/70 dark:border-rose-400/35',
    iconBg: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    valueText: 'text-rose-700 dark:text-rose-300',
  },
  sky: {
    border: 'border-sky-300/65 dark:border-sky-400/30',
    iconBg: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    valueText: 'text-sky-700 dark:text-sky-300',
  },
};

interface KPIStatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  tone?: KpiTone;
  onClick?: () => void;
  active?: boolean;
}

export function KPIStatCard({
  label,
  value,
  subtitle,
  icon,
  tone = 'default',
  onClick,
  active = false,
}: KPIStatCardProps) {
  const styles = TONE_MAP[tone];
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`midnights-card rounded-2xl p-4 text-left transition-all ${styles.border} ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-violet-400 dark:hover:border-violet-300/60 focus-visible:outline-2 focus-visible:outline-violet-400'
          : ''
      } ${active ? 'ring-2 ring-violet-400/70 dark:ring-violet-400/60' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-[#D8DCEB]/75">
            {label}
          </p>
          <p className={`mt-1.5 text-2xl font-bold tracking-tight ${styles.valueText}`}>{value}</p>
        </div>
        {icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${styles.iconBg}`}>
            {icon}
          </div>
        )}
      </div>
      {subtitle && (
        <p className="mt-2 text-xs text-slate-500 dark:text-[#D8DCEB]/70 line-clamp-2">{subtitle}</p>
      )}
    </Tag>
  );
}
