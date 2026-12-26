import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';

/**
 * Unified accessible semantic colour palette shared across Officer and
 * Department dashboards. Every status is also paired with text labels,
 * counts, percentages, and/or stroke patterns so colour is never the sole cue.
 */
export const SEMANTIC_COLORS = {
  pending: '#D97706',    // Amber-600
  inProgress: '#2563EB', // Blue-600
  resolved: '#0D9488',   // Teal-600
  overdue: '#DC2626',    // Red-600
  assigned: '#334155',   // Slate-700 (neutral total reference)
} as const;

export interface BarChartDatum {
  label: string;
  value: number;
  sublabel?: string;
  color?: string;
  href?: string;
}

export function HorizontalBarChart({
  title,
  subtitle,
  data,
  emptyMessage = 'No data available for the selected period.',
  defaultColor = SEMANTIC_COLORS.inProgress,
}: {
  title: string;
  subtitle?: string;
  data: BarChartDatum[];
  emptyMessage?: string;
  defaultColor?: string;
}) {
  const navigate = useNavigate();
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0F354D]">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-[#556977]">{subtitle}</p> : null}
      </div>

      {data.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFB] py-8 text-center">
          <BarChart3 className="h-6 w-6 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-2 text-xs text-[#647885]">{emptyMessage}</p>
        </div>
      ) : (
        <div className="space-y-3" role="list" aria-label={title}>
          {data.map((item) => {
            const widthPct = Math.max((item.value / maxVal) * 100, item.value > 0 ? 4 : 0);
            const sharePct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            const isActive = hoveredLabel === item.label;
            const color = item.color ?? defaultColor;

            const inner = (
              <>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-[#1A2B36]">{item.label}</span>
                  <span className="shrink-0 font-bold text-[#0F354D]">
                    {item.value}{' '}
                    <span className="font-normal text-[#556977]">
                      {item.sublabel ?? `(${sharePct}%)`}
                    </span>
                  </span>
                </div>
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#EEF2F4]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${widthPct}%`, backgroundColor: color }}
                  />
                </div>
                {isActive && item.href ? (
                  <p className="text-[11px] font-medium text-[#0D9488]">
                    Click to inspect {item.value} matching record{item.value === 1 ? '' : 's'} →
                  </p>
                ) : null}
              </>
            );

            if (item.href) {
              return (
                <button
                  key={item.label}
                  type="button"
                  role="listitem"
                  onClick={() => navigate(item.href!)}
                  onMouseEnter={() => setHoveredLabel(item.label)}
                  onMouseLeave={() => setHoveredLabel(null)}
                  onFocus={() => setHoveredLabel(item.label)}
                  onBlur={() => setHoveredLabel(null)}
                  className="block w-full space-y-1.5 rounded-xl p-1.5 text-left transition-colors hover:bg-[#F8FAFB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                >
                  {inner}
                </button>
              );
            }

            return (
              <div key={item.label} role="listitem" className="space-y-1.5 p-1">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* A. Complaint Status Distribution — Accessible Donut Chart                  */
/* -------------------------------------------------------------------------- */

export interface DonutSlice {
  key: 'pending' | 'inProgress' | 'resolved' | 'overdue';
  label: string;
  count: number;
  color: string;
  patternHint: string;
  href?: string;
}

export function StatusDonutChart({
  title,
  subtitle,
  slices,
  emptyMessage = 'No complaints available for the selected period.',
}: {
  title: string;
  subtitle?: string;
  slices: DonutSlice[];
  emptyMessage?: string;
}) {
  const navigate = useNavigate();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.count, 0);

  const size = 184;
  const stroke = 28;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const activeSlice = slices.find((s) => s.key === activeKey) ?? null;

  return (
    <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#0F354D]">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-[#556977]">{subtitle}</p> : null}
      </div>

      {total === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFB] py-10 text-center">
          <BarChart3 className="h-6 w-6 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-2 text-xs text-[#647885]">{emptyMessage}</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {/* Donut SVG */}
          <div className="relative shrink-0">
            <svg
              viewBox={`0 0 ${size} ${size}`}
              width={size}
              height={size}
              role="img"
              aria-label={`${title}: ${slices.map((s) => `${s.label} ${s.count}`).join(', ')}`}
              className="block"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="#EEF2F4"
                strokeWidth={stroke}
              />
              {slices.map((slice) => {
                if (slice.count <= 0) return null;
                const dash = (slice.count / total) * circumference;
                const offset = -cumulativeOffset;
                cumulativeOffset += dash;
                const pct = Math.round((slice.count / total) * 100);
                const isActive = activeKey === slice.key;
                return (
                  <circle
                    key={slice.key}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={isActive ? stroke + 4 : stroke}
                    strokeDasharray={`${Math.max(dash - 1.5, 1)} ${circumference}`}
                    strokeDashoffset={offset}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    className={slice.href ? 'cursor-pointer' : ''}
                    onMouseEnter={() => setActiveKey(slice.key)}
                    onMouseLeave={() => setActiveKey(null)}
                    onClick={() => slice.href && navigate(slice.href)}
                  >
                    <title>{`${slice.label}: ${slice.count} (${pct}%)`}</title>
                  </circle>
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-extrabold text-[#0F354D]">
                {activeSlice ? activeSlice.count : total}
              </span>
              <span className="max-w-[92px] text-[10px] font-semibold uppercase tracking-wider text-[#556977]">
                {activeSlice ? `${activeSlice.label} (${Math.round((activeSlice.count / total) * 100)}%)` : 'Total Cases'}
              </span>
            </div>
          </div>

          {/* Clickable accessible legend with counts & percentages */}
          <ul className="w-full flex-1 space-y-2" aria-label="Status breakdown legend">
            {slices.map((slice) => {
              const pct = total > 0 ? Math.round((slice.count / total) * 100) : 0;
              const content = (
                <div className="flex w-full items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-bold text-[#0F354D]">
                        {slice.label}
                      </span>
                      <span className="block truncate text-[10px] text-[#647885]">
                        {slice.patternHint}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <span className="font-extrabold text-[#0F354D]">{slice.count}</span>
                    <span className="ml-1.5 inline-block min-w-[36px] rounded bg-[#F1F5F6] px-1.5 py-0.5 text-center text-[11px] font-semibold text-[#334A59]">
                      {pct}%
                    </span>
                  </div>
                </div>
              );

              return (
                <li key={slice.key}>
                  {slice.href ? (
                    <button
                      type="button"
                      onMouseEnter={() => setActiveKey(slice.key)}
                      onMouseLeave={() => setActiveKey(null)}
                      onFocus={() => setActiveKey(slice.key)}
                      onBlur={() => setActiveKey(null)}
                      onClick={() => navigate(slice.href!)}
                      className={`w-full rounded-xl border px-3 py-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 ${
                        activeKey === slice.key
                          ? 'border-[#94A3B8] bg-[#F8FAFB]'
                          : 'border-[#E7ECEE] bg-white hover:bg-[#F8FAFB]'
                      }`}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[#E7ECEE] bg-white px-3 py-2">
                      {content}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* B. Officer Workload Analysis — Grouped Horizontal Bar Chart                */
/* -------------------------------------------------------------------------- */

export interface OfficerWorkloadDatum {
  officerId: string;
  assigned: number;
  pending: number;
  overdue: number;
  href?: string;
}

export function GroupedOfficerBarChart({
  title,
  subtitle,
  rows,
  emptyMessage = 'No officer workload records available for the selected period.',
}: {
  title: string;
  subtitle?: string;
  rows: OfficerWorkloadDatum[];
  emptyMessage?: string;
}) {
  const navigate = useNavigate();
  const maxVal = Math.max(...rows.map((r) => Math.max(r.assigned, r.pending, r.overdue)), 1);

  return (
    <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F354D]">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-[#556977]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#334A59]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SEMANTIC_COLORS.assigned }} aria-hidden="true" />
            Assigned
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SEMANTIC_COLORS.pending }} aria-hidden="true" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SEMANTIC_COLORS.overdue }} aria-hidden="true" />
            Overdue
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFB] py-8 text-center">
          <BarChart3 className="h-6 w-6 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-2 text-xs text-[#647885]">{emptyMessage}</p>
        </div>
      ) : (
        <div className="space-y-4" role="list" aria-label={title}>
          {rows.map((r) => {
            const pct = (val: number) => (val > 0 ? Math.max((val / maxVal) * 100, 6) : 0);
            const series = [
              { key: 'Assigned', val: r.assigned, color: SEMANTIC_COLORS.assigned },
              { key: 'Pending', val: r.pending, color: SEMANTIC_COLORS.pending },
              { key: 'Overdue', val: r.overdue, color: SEMANTIC_COLORS.overdue },
            ];
            return (
              <div
                key={r.officerId}
                role="listitem"
                className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB]/60 p-3"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-[#0F354D]">{r.officerId}</span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-[#334155]">
                      Assigned: <strong>{r.assigned}</strong>
                    </span>
                    <span className="text-amber-800">
                      Pending: <strong>{r.pending}</strong>
                    </span>
                    <span className={r.overdue > 0 ? 'text-red-700' : 'text-[#647885]'}>
                      Overdue: <strong>{r.overdue}</strong>
                    </span>
                    {r.href ? (
                      <button
                        type="button"
                        onClick={() => navigate(r.href!)}
                        className="font-semibold text-[#2563EB] hover:underline focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                      >
                        Inspect →
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="space-y-1.5">
                  {series.map((s) => (
                    <div key={s.key} className="flex items-center gap-2">
                      <span className="w-16 shrink-0 text-[10px] font-medium text-[#556977]">
                        {s.key}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E6ECEF]">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct(s.val)}%`, backgroundColor: s.color }}
                          title={`${r.officerId} — ${s.key}: ${s.val}`}
                        />
                      </div>
                      <span className="w-6 shrink-0 text-right text-[10px] font-bold text-[#0F354D]">
                        {s.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* C. SLA Performance Trend — Accessible Dual Line Chart (Actual Only)        */
/* -------------------------------------------------------------------------- */

export interface SlaTrendPoint {
  label: string;
  compliant: number;
  breaches: number;
}

export function SlaPerformanceLineChart({
  title,
  subtitle,
  points,
  emptyMessage = 'No recorded SLA completions or breaches in the selected period.',
}: {
  title: string;
  subtitle?: string;
  points: SlaTrendPoint[];
  emptyMessage?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 640;
  const height = 228;
  const padX = 40;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const maxY = Math.max(...points.flatMap((p) => [p.compliant, p.breaches]), 1);
  const toX = (idx: number) =>
    points.length <= 1 ? padX + plotW / 2 : padX + (idx / (points.length - 1)) * plotW;
  const toY = (val: number) => padTop + plotH - (val / maxY) * plotH;

  const compliantPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(p.compliant).toFixed(1)}`)
    .join(' ');
  const breachPath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(1)} ${toY(p.breaches).toFixed(1)}`)
    .join(' ');

  const ticks = Array.from(
    new Map([0, 0.5, 1].map((t) => [Math.round(maxY * t), t])).entries()
  );

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] ?? null : null;

  return (
    <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F354D]">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-[#556977]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-[#334A59]">
          <span className="inline-flex items-center gap-1.5">
            <svg width="18" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="18" y2="4" stroke={SEMANTIC_COLORS.resolved} strokeWidth="2.5" />
            </svg>
            SLA Compliant (On Time)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="18" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="18" y2="4" stroke={SEMANTIC_COLORS.overdue} strokeWidth="2.5" strokeDasharray="4 2" />
            </svg>
            SLA Breaches (Late / Overdue)
          </span>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl bg-[#F8FAFB] py-10 text-center">
          <BarChart3 className="h-6 w-6 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-2 max-w-md text-xs text-[#647885]">{emptyMessage}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Interactive hover readout bar (never clipped by SVG edges) */}
          <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAFB] px-3 py-1 text-[11px] text-[#334A59]">
            {activePoint ? (
              <>
                <span className="font-bold text-[#0F354D]">{activePoint.label}</span>
                <span>
                  <strong className="text-teal-700">{activePoint.compliant}</strong> compliant ·{' '}
                  <strong className="text-red-700">{activePoint.breaches}</strong> breach
                  {activePoint.breaches === 1 ? '' : 'es'}
                </span>
              </>
            ) : (
              <span className="text-[#647885]">
                Hover or focus any date point to inspect exact SLA counts.
              </span>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={title}
              className="h-auto w-full min-w-[340px]"
            >
              {ticks.map(([val, tick]) => {
                const y = padTop + plotH * (1 - tick);
                return (
                  <g key={val}>
                    <line x1={padX} x2={width - padX} y1={y} y2={y} stroke="#E2E8EC" strokeDasharray="3 3" />
                    <text x={padX - 10} y={y + 4} textAnchor="end" fontSize="11" fill="#556977">
                      {val}
                    </text>
                  </g>
                );
              })}

              {points.length > 1 ? (
                <>
                  <path d={compliantPath} fill="none" stroke={SEMANTIC_COLORS.resolved} strokeWidth="2.5" strokeLinejoin="round" />
                  <path
                    d={breachPath}
                    fill="none"
                    stroke={SEMANTIC_COLORS.overdue}
                    strokeWidth="2.5"
                    strokeDasharray="6 3"
                    strokeLinejoin="round"
                  />
                </>
              ) : null}

              {points.map((p, idx) => {
                const x = toX(idx);
                const isActive = hoveredIdx === idx;
                return (
                  <g
                    key={p.label}
                    tabIndex={0}
                    role="button"
                    aria-label={`${p.label}: ${p.compliant} SLA compliant, ${p.breaches} SLA breaches`}
                    className="cursor-pointer focus:outline-none"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                  >
                    <rect x={x - 20} y={padTop} width={40} height={plotH + 24} fill="transparent" />
                    {isActive ? (
                      <line x1={x} x2={x} y1={padTop} y2={padTop + plotH} stroke="#CBD5E1" strokeWidth="1" />
                    ) : null}
                    <circle
                      cx={x}
                      cy={toY(p.compliant)}
                      r={isActive ? 5.5 : 4}
                      fill={SEMANTIC_COLORS.resolved}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={x - (isActive ? 4.5 : 3.5)}
                      y={toY(p.breaches) - (isActive ? 4.5 : 3.5)}
                      width={isActive ? 9 : 7}
                      height={isActive ? 9 : 7}
                      rx="1"
                      fill={SEMANTIC_COLORS.overdue}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text x={x} y={height - 10} textAnchor="middle" fontSize="11" fill={isActive ? '#0F354D' : '#556977'} fontWeight={isActive ? 700 : 500}>
                      {p.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </section>
  );
}
