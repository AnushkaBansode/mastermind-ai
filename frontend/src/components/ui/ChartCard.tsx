import type { ReactNode } from 'react';
import { EmptyState } from './StateViews';
import { useLanguage } from '../../context/LanguageContext';

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

const DEFAULT_COLORS = [
  '#8B5CF6',
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
  '#0EA5E9',
  '#A855F7',
  '#14B8A6',
];

export function ChartCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#D8DCEB]/75">{subtitle}</p>
          )}
        </div>
        {badge && (
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function HorizontalBarChart({ data, emptyTitle }: { data: ChartDatum[]; emptyTitle?: string }) {
  const { t } = useLanguage();
  const nonZero = data.filter((d) => d.value >= 0);
  const maxVal = Math.max(1, ...nonZero.map((d) => d.value));
  const total = nonZero.reduce((sum, d) => sum + d.value, 0);

  if (nonZero.length === 0) {
    return <EmptyState title={emptyTitle ?? t.common.noData} />;
  }

  return (
    <div className="space-y-3">
      {nonZero.map((item, idx) => {
        const widthPct = Math.round((item.value / maxVal) * 100);
        const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
        const fill = item.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-[#0B1026] dark:text-[#F5F3FF]">
                {item.label}
              </span>
              <span className="shrink-0 font-semibold text-slate-600 dark:text-[#D8DCEB]">
                {item.value}
                {total > 0 ? ` (${sharePct}%)` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-indigo-100/80 dark:bg-[#0B1026]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.max(item.value > 0 ? 4 : 0, widthPct)}%`, backgroundColor: fill }}
              />
            </div>
            {item.hint && (
              <p className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/65">{item.hint}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DonutBreakdownChart({ data, centerLabel }: { data: ChartDatum[]; centerLabel?: string }) {
  const { t } = useLanguage();
  const positive = data.filter((d) => d.value > 0);
  const total = positive.reduce((s, d) => s + d.value, 0);

  if (total === 0) {
    return <EmptyState title={t.common.noData} />;
  }

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90" role="img" aria-label={centerLabel ?? 'Distribution'}>
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            className="text-indigo-100 dark:text-[#0B1026]"
          />
          {positive.map((slice, idx) => {
            const len = (slice.value / total) * circumference;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={slice.label}
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke={slice.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                strokeWidth="12"
                strokeDasharray={`${len} ${circumference - len}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-bold text-[#0B1026] dark:text-[#F5F3FF]">{total}</span>
          {centerLabel && (
            <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#D8DCEB]/70">
              {centerLabel}
            </span>
          )}
        </div>
      </div>

      <div className="grid w-full grid-cols-1 gap-2 text-xs">
        {positive.map((slice, idx) => {
          const pct = Math.round((slice.value / total) * 100);
          return (
            <div key={slice.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length] }}
                />
                <span className="truncate text-slate-700 dark:text-[#D8DCEB]">{slice.label}</span>
              </div>
              <span className="shrink-0 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                {slice.value} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
