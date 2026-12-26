import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, Filter, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import {
  buildCategoryDistribution,
  buildLocalityBarData,
  buildOfficerWorkloadBars,
  buildSlaPerformanceTrend,
  buildStatusDonutSlices,
  computeDepartmentMetrics,
  filterByDateRange,
  type DateRangeKey,
} from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import {
  GroupedOfficerBarChart,
  HorizontalBarChart,
  SlaPerformanceLineChart,
  StatusDonutChart,
} from '../../components/admin/AdminCharts';

export function DepartmentAnalyticsPage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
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
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(cases.map((c) => (c.category_label || 'Uncategorized').split('—')[0].trim()))
      ).sort(),
    [cases]
  );

  const filteredCases = useMemo(() => {
    let list = filterByDateRange(cases, dateRange);
    if (categoryFilter !== 'all') {
      list = list.filter(
        (c) => (c.category_label || 'Uncategorized').split('—')[0].trim() === categoryFilter
      );
    }
    return list;
  }, [cases, dateRange, categoryFilter]);

  const statusSlices = useMemo(
    () => buildStatusDonutSlices(filteredCases, preview.basePath),
    [filteredCases, preview.basePath]
  );
  const officerBars = useMemo(
    () => buildOfficerWorkloadBars(filteredCases, preview.basePath),
    [filteredCases, preview.basePath]
  );
  const slaTrend = useMemo(() => buildSlaPerformanceTrend(filteredCases), [filteredCases]);
  const categoryBars = useMemo(
    () => buildCategoryDistribution(filteredCases, preview.basePath),
    [filteredCases, preview.basePath]
  );
  const localityBars = useMemo(
    () => buildLocalityBarData(filteredCases, preview.basePath),
    [filteredCases, preview.basePath]
  );
  const metrics = useMemo(() => computeDepartmentMetrics(filteredCases), [filteredCases]);

  const hiddenCount = useMemo(
    () => filteredCases.filter((c) => c.identity_hiding).length,
    [filteredCases]
  );

  return (
    <DepartmentLayout
      title="Performance Analytics"
      subtitle={
        preview.enabled
          ? 'SYNTHETIC DEMO PREVIEW — Computed from DEMO-NND-* records.'
          : 'Operational visuals computed strictly from authorized backend records.'
      }
    >
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#DDE3E6] bg-white px-3 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
            <label htmlFor="analytics-period" className="font-semibold text-[#556977]">
              Period:
            </label>
            <select
              id="analytics-period"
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

          <div className="flex items-center gap-2 rounded-xl border border-[#DDE3E6] bg-white px-3 py-1.5 text-xs">
            <Filter className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <label htmlFor="analytics-category" className="font-semibold text-[#556977]">
              Category:
            </label>
            <select
              id="analytics-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-transparent font-bold text-[#0F354D] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-xs text-[#556977]">
          Showing <strong className="text-[#0F354D]">{filteredCases.length}</strong> record
          {filteredCases.length === 1 ? '' : 's'}
        </p>
      </div>

      {/* Honest Data Source & Missing Backend Support Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-3.5 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p className="leading-relaxed">
          All visuals derive strictly from returned grievance records and recorded{' '}
          <code>status_history</code> timestamps—predicted SLA risk is never plotted as historical
          performance. Server-side rolling SLA snapshot aggregation and row-level department
          filtering on <code>GET /api/grievances</code> are not yet exposed by the backend.
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-64 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* A. Complaint Status Distribution + C. SLA Performance Trend */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <StatusDonutChart
              title="A. Complaint Status Distribution"
              subtitle="Pending (Amber), In Progress (Blue), Resolved (Teal), Overdue (Red). Click any segment to filter the complaint register."
              slices={statusSlices}
            />
            <SlaPerformanceLineChart
              title="C. SLA Performance Trend"
              subtitle={
                metrics.slaCompliancePct !== null
                  ? `Actual on-time rate: ${metrics.slaCompliancePct}% (${metrics.onTimeResolved} on-time, ${metrics.lateResolved} late, ${metrics.overdue} currently overdue).`
                  : 'Actual SLA compliance (solid teal) vs breaches (dashed red) over time.'
              }
              points={slaTrend}
            />
          </div>

          {/* B. Officer Workload Analysis */}
          <GroupedOfficerBarChart
            title="B. Officer Workload Analysis"
            subtitle="Comparing assigned, pending, and overdue counts per officer ID to spot caseload imbalance."
            rows={officerBars}
          />

          {/* D. Complaint Category Analysis (+ Verified Locality Volume) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <HorizontalBarChart
              title="D. Complaint Category Analysis"
              subtitle="Volume by category. Click any bar to inspect matching complaints."
              data={categoryBars}
            />
            <HorizontalBarChart
              title="Verified Locality Volume"
              subtitle={
                hiddenCount > 0
                  ? `Broad non-masked localities only (${hiddenCount} identity-protected record${hiddenCount === 1 ? '' : 's'} excluded).`
                  : 'Broad non-masked localities with submitted grievances.'
              }
              data={localityBars}
              emptyMessage="No non-masked locality records available for this selection."
            />
          </div>
        </div>
      )}
    </DepartmentLayout>
  );
}
