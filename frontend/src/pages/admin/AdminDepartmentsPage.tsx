import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Building2 } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import {
  buildCategoryDistribution,
  buildSlaPerformanceTrend,
  isOverdue,
} from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';
import {
  HorizontalBarChart,
  SEMANTIC_COLORS,
  SlaPerformanceLineChart,
} from '../../components/admin/AdminCharts';

interface DeptStat {
  departmentId: string;
  departmentName: string;
  total: number;
  pending: number;
  resolved: number;
  overdue: number;
  escalated: number;
  slaPct: number | null;
}

export function AdminDepartmentsPage() {
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listGrievances()
        : await grievanceService.listGrievances('SUPERVISOR');
      setCases(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load department performance.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const deptStats = useMemo<DeptStat[]>(() => {
    const map = new Map<
      string,
      DeptStat & { onTime: number; late: number }
    >();
    for (const c of cases) {
      const id = c.department_id ?? 'UNASSIGNED';
      const name = c.department_name || 'Pending Assignment';
      const row = map.get(id) ?? {
        departmentId: id,
        departmentName: name,
        total: 0,
        pending: 0,
        resolved: 0,
        overdue: 0,
        escalated: 0,
        slaPct: null,
        onTime: 0,
        late: 0,
      };
      row.total += 1;
      if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
        row.resolved += 1;
        if (c.due_at) {
          const closed = [...c.status_history]
            .reverse()
            .find((h) => h.status === 'RESOLVED' || h.status === 'CLOSED');
          if (closed) {
            if (Date.parse(closed.timestamp) <= Date.parse(c.due_at)) row.onTime += 1;
            else row.late += 1;
          }
        }
      } else {
        row.pending += 1;
      }
      if (isOverdue(c)) row.overdue += 1;
      if (c.sla_prediction?.escalation_triggered) row.escalated += 1;
      map.set(id, row);
    }
    return Array.from(map.values())
      .map(({ onTime, late, ...rest }) => ({
        ...rest,
        slaPct: onTime + late > 0 ? Math.round((onTime / (onTime + late)) * 100) : null,
      }))
      .sort((a, b) => b.pending - a.pending);
  }, [cases]);

  const backlogBars = useMemo(
    () =>
      deptStats.map((d) => ({
        label: d.departmentName,
        value: d.pending,
        color: d.overdue > 0 ? SEMANTIC_COLORS.overdue : SEMANTIC_COLORS.pending,
        sublabel: `(${d.overdue} overdue)`,
      })),
    [deptStats]
  );

  const slaTrend = useMemo(() => buildSlaPerformanceTrend(cases), [cases]);
  const categoryBars = useMemo(
    () => buildCategoryDistribution(cases, preview.basePath),
    [cases, preview.basePath]
  );

  return (
    <AdminLayout
      title="Department Performance Comparison"
      subtitle="Clear, metric-defined comparison of backlog, SLA compliance, and escalations across departments."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'Departments' },
      ]}
    >
      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-52 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <HorizontalBarChart
              title="Department Backlog Comparison (Open Cases)"
              subtitle="Red indicates departments carrying at least one overdue case."
              data={backlogBars}
            />
            <SlaPerformanceLineChart
              title="District SLA Performance Trend"
              subtitle="Actual on-time resolutions vs breaches across recorded timestamps."
              points={slaTrend}
            />
          </div>

          <HorizontalBarChart
            title="Category-wise Complaint Volume"
            subtitle="Total district volume grouped by complaint category."
            data={categoryBars}
          />

          <section className="overflow-hidden rounded-2xl border border-[#DCE2E6] bg-white">
            <div className="border-b border-[#E7ECEE] px-5 py-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">Detailed Department Metrics</h2>
              </div>
            </div>
            {deptStats.length === 0 ? (
              <p className="px-5 py-10 text-center text-xs text-[#647885]">
                No department records available.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                    <tr>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Open Backlog</th>
                      <th className="px-4 py-3">Resolved</th>
                      <th className="px-4 py-3">Overdue</th>
                      <th className="px-4 py-3">Escalations</th>
                      <th className="px-4 py-3">SLA Compliance</th>
                      <th className="px-4 py-3 text-right">Records</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F4]">
                    {deptStats.map((d) => (
                      <tr key={d.departmentId} className="hover:bg-[#F8FAFB]">
                        <td className="px-4 py-3.5 font-semibold text-[#0F354D]">
                          {d.departmentName}
                        </td>
                        <td className="px-4 py-3.5">{d.total}</td>
                        <td className="px-4 py-3.5 font-semibold text-amber-800">{d.pending}</td>
                        <td className="px-4 py-3.5 font-semibold text-teal-800">{d.resolved}</td>
                        <td className={`px-4 py-3.5 font-semibold ${d.overdue > 0 ? 'text-red-700' : 'text-[#647885]'}`}>
                          {d.overdue}
                        </td>
                        <td className="px-4 py-3.5">{d.escalated}</td>
                        <td className="px-4 py-3.5 font-bold text-[#0F354D]">
                          {d.slaPct !== null ? `${d.slaPct}%` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link
                            to={`${preview.basePath}/department/grievances`}
                            className="font-semibold text-[#0D9488] hover:underline"
                          >
                            View →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
