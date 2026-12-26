import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertOctagon,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import {
  buildAttentionInsights,
  buildSlaPerformanceTrend,
  buildStatusDonutSlices,
  computeDepartmentMetrics,
  filterByDateRange,
  type DateRangeKey,
} from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import {
  SlaPerformanceLineChart,
  StatusDonutChart,
} from '../../components/admin/AdminCharts';

const PERIOD_LABEL: Record<DateRangeKey, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  all: 'All available records',
};

export function DepartmentOverviewPage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listGrievances()
        : await grievanceService.listGrievances('SUPERVISOR');
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load department operations data.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const periodCases = useMemo(() => filterByDateRange(cases, dateRange), [cases, dateRange]);
  const metrics = useMemo(() => computeDepartmentMetrics(periodCases), [periodCases]);
  const statusSlices = useMemo(
    () => buildStatusDonutSlices(periodCases, preview.basePath),
    [periodCases, preview.basePath]
  );
  const slaTrend = useMemo(() => buildSlaPerformanceTrend(periodCases), [periodCases]);
  const insights = useMemo(() => buildAttentionInsights(periodCases), [periodCases]);

  const deptLabel = preview.adapter
    ? preview.adapter.departmentName
    : user?.departmentId
      ? `Department ${user.departmentId}`
      : 'All Authorized Department Records';

  return (
    <DepartmentLayout
      title="Department Overview"
      subtitle={`${deptLabel} · Reporting period: ${PERIOD_LABEL[dateRange]}`}
    >
      {/* Period Selector & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-[#DDE3E6] bg-white px-3 py-1.5 text-xs">
          <Calendar className="h-3.5 w-3.5 text-[#0E7478]" aria-hidden="true" />
          <label htmlFor="dept-period" className="font-semibold text-[#556977]">
            Period:
          </label>
          <select
            id="dept-period"
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
            className="bg-transparent font-bold text-[#0F354D] focus:outline-none"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="all">All records</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-semibold">Unable to load department metrics</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-800"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* 7 Department KPIs — unified semantic colours */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <DeptKpi label="Total Received" value={metrics.total} loading={loading} icon={ClipboardList} />
        <DeptKpi label="Pending" value={metrics.pending} loading={loading} icon={Clock} accent="text-amber-700" />
        <DeptKpi label="In Progress" value={metrics.inProgress} loading={loading} icon={RefreshCw} accent="text-blue-700" />
        <DeptKpi label="Resolved" value={metrics.resolved} loading={loading} icon={CheckCircle2} accent="text-teal-700" />
        <DeptKpi label="Overdue" value={metrics.overdue} loading={loading} icon={AlertCircle} accent="text-red-700" />
        <DeptKpi label="Escalated" value={metrics.escalated} loading={loading} icon={AlertOctagon} accent="text-red-700" />
        <DeptKpi
          label="SLA Compliance"
          value={metrics.slaCompliancePct !== null ? `${metrics.slaCompliancePct}%` : '—'}
          loading={loading}
          icon={CheckCircle2}
          accent="text-teal-700"
        />
      </div>

      {/* Main grid: Status Donut + Requires Department Attention */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="h-72 animate-pulse rounded-2xl bg-white" />
          ) : (
            <>
              <StatusDonutChart
                title="Complaint Status Distribution"
                subtitle="Open cases past due_at are counted under Overdue so percentages sum to 100%. Click any segment to inspect records."
                slices={statusSlices}
              />
              <SlaPerformanceLineChart
                title="SLA Performance Trend (Actual Recorded Outcomes)"
                subtitle={`Actual on-time resolutions vs late/overdue breaches in ${PERIOD_LABEL[dateRange].toLowerCase()}. Does not display predictions as history.`}
                points={slaTrend}
              />
            </>
          )}
        </div>

        <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-[#0F354D]">Requires Department Attention</h2>
            <p className="mt-0.5 text-xs text-[#556977]">
              Decision-support signals based on live backend records.
            </p>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2].map((k) => (
                <div key={k} className="h-20 animate-pulse rounded-xl bg-[#F1F5F6]" />
              ))}
            </div>
          ) : insights.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl bg-[#F8FAFB] py-8 text-center">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-[#556977]">
                No immediate administrative bottlenecks detected for this period.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {insights.map((ins) => (
                <li
                  key={ins.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    ins.severity === 'high'
                      ? 'border-rose-200 bg-rose-50/70'
                      : 'border-amber-200 bg-amber-50/70'
                  }`}
                >
                  <p className="font-bold text-[#0F354D]">{ins.title}</p>
                  <p className="mt-1 text-[#334A59]">{ins.evidence}</p>
                  <p className="mt-1 text-[11px] text-[#556977]">
                    Suggested review: {ins.suggestedReview}
                  </p>
                  <Link
                    to={`${preview.basePath}${ins.href}`}
                    className="mt-2 inline-flex items-center gap-1 font-semibold text-[#0E7478] hover:underline"
                  >
                    <span>Inspect records</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quick navigation strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { to: '/department/workload', title: 'Officer Workload', desc: 'Monitor case balance across officers.' },
          { to: '/department/locality', title: 'Nanded Locality Intelligence', desc: 'Spot repeated taluka and locality issues.' },
          { to: '/department/escalations', title: 'SLA Escalations', desc: 'Review and acknowledge active SLA alerts.' },
        ].map((card) => (
          <Link
            key={card.to}
            to={`${preview.basePath}${card.to}`}
            className="group rounded-2xl border border-[#DDE3E6] bg-white p-4 transition-colors hover:border-[#0E7478]"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-[#0F354D] group-hover:text-[#0E7478]">
                {card.title}
              </p>
              <ArrowRight className="h-4 w-4 text-[#9AB0BC] group-hover:text-[#0E7478]" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-[#556977]">{card.desc}</p>
          </Link>
        ))}
      </div>
    </DepartmentLayout>
  );
}

function DeptKpi({
  label,
  value,
  loading,
  icon: Icon,
  accent = 'text-[#0F354D]',
}: {
  label: string;
  value: number | string;
  loading: boolean;
  icon: typeof ClipboardList;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#DDE3E6] bg-white p-3.5">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#647885]">
          {label}
        </span>
        <Icon className="h-3.5 w-3.5 shrink-0 text-[#9AB0BC]" aria-hidden="true" />
      </div>
      {loading ? (
        <div className="mt-2.5 h-6 w-10 animate-pulse rounded bg-[#E7ECEE]" />
      ) : (
        <p className={`mt-1.5 text-xl font-extrabold ${accent}`}>{value}</p>
      )}
    </div>
  );
}
