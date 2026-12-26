import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Info, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { buildOfficerWorkload, buildOfficerWorkloadBars } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import { GroupedOfficerBarChart } from '../../components/admin/AdminCharts';

export function DepartmentWorkloadPage() {
  const { user } = useAuth();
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
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load officer workload.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const rows = useMemo(() => buildOfficerWorkload(cases), [cases]);
  const chartRows = useMemo(
    () => buildOfficerWorkloadBars(cases, preview.basePath),
    [cases, preview.basePath]
  );

  const hasImbalance = useMemo(() => {
    const activeRows = rows.filter((r) => r.officerId !== 'Unassigned');
    if (activeRows.length < 2) return false;
    const minLoad = Math.min(...activeRows.map((r) => r.pending + r.inProgress));
    const maxLoad = Math.max(...activeRows.map((r) => r.pending + r.inProgress));
    return maxLoad >= minLoad + 3 && maxLoad >= minLoad * 2;
  }, [rows]);

  return (
    <DepartmentLayout
      title="Officer Workload"
      subtitle="Neutral operational caseload distribution across authorized officers."
    >
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-4 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p className="leading-relaxed">
          Higher pending counts may reflect complex investigations, multi-department dependencies,
          or sensitive human-review holds. This view supports balanced resource allocation rather
          than automated performance scoring.
        </p>
      </div>

      {hasImbalance ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Possible Workload Imbalance Detected:</strong> Open case counts vary
          significantly between officers. Review underlying cases before redistributing assignments.
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="h-56 animate-pulse rounded-2xl bg-white" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
          <Users className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#556977]">No officer workload records available.</p>
        </div>
      ) : (
        <div className="space-y-6">
          <GroupedOfficerBarChart
            title="Officer Workload Comparison"
            subtitle="Side-by-side assigned, pending, and overdue counts per officer ID."
            rows={chartRows}
          />
          <div className="overflow-hidden rounded-2xl border border-[#DDE3E6] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                  <tr>
                    <th className="px-4 py-3">Officer ID</th>
                    <th className="px-4 py-3">Assigned</th>
                    <th className="px-4 py-3">Pending</th>
                    <th className="px-4 py-3">In Progress</th>
                    <th className="px-4 py-3">Resolved</th>
                    <th className="px-4 py-3">Overdue</th>
                    <th className="px-4 py-3 text-right">Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F4]">
                  {rows.map((r) => (
                    <tr key={r.officerId} className="hover:bg-[#F8FAFB]">
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono font-bold text-[#0F354D]">
                        {r.officerId}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#334155]">{r.assigned}</td>
                      <td className="px-4 py-3.5 font-semibold text-amber-800">{r.pending}</td>
                      <td className="px-4 py-3.5 font-semibold text-blue-800">{r.inProgress}</td>
                      <td className="px-4 py-3.5 font-semibold text-teal-800">{r.resolved}</td>
                      <td className={`px-4 py-3.5 font-semibold ${r.overdue > 0 ? 'text-red-700' : 'text-[#647885]'}`}>
                        {r.overdue}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          to={
                            r.officerId === 'Unassigned'
                              ? `${preview.basePath}/department/grievances`
                              : `${preview.basePath}/department/grievances?assignee=${encodeURIComponent(r.officerId)}`
                          }
                          className="font-semibold text-[#2563EB] hover:underline"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DepartmentLayout>
  );
}
