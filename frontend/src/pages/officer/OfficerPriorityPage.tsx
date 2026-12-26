import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, Clock, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { isApproachingSla, isOverdue } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { OfficerLayout } from '../../components/officer/OfficerLayout';
import { AdminGrievanceTable } from '../../components/admin/AdminGrievanceTable';

export function OfficerPriorityPage() {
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
        : await grievanceService.listGrievances('OFFICER');
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId || r.assignee_id === user.actorId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load priority queue.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.actorId, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const groups = useMemo(() => {
    const open = cases.filter((c) => c.status !== 'RESOLVED' && c.status !== 'CLOSED');
    return {
      overdue: open.filter(isOverdue),
      approaching: open.filter(isApproachingSla),
      highPriority: open.filter((c) => c.urgency === 'high' && !isOverdue(c) && !isApproachingSla(c)),
      sensitive: open.filter((c) => c.sensitive),
    };
  }, [cases]);

  const detailHref = (c: GrievanceCase) =>
    `${preview.basePath}/officer/grievances/${encodeURIComponent(c.public_reference)}`;

  return (
    <OfficerLayout
      title="Priority & Overdue Triage"
      subtitle="Cases grouped by actual SLA deadline status, priority, and policy sensitivity."
    >
      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-32 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F354D]">
                Overdue ({groups.overdue.length})
              </h2>
            </div>
            <AdminGrievanceTable
              items={groups.overdue}
              getDetailHref={detailHref}
              pageSize={5}
              emptyMessage="No overdue grievances."
            />
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F354D]">
                Approaching SLA (Within 24 Hours) ({groups.approaching.length})
              </h2>
            </div>
            <AdminGrievanceTable
              items={groups.approaching}
              getDetailHref={detailHref}
              pageSize={5}
              emptyMessage="No cases approaching their SLA deadline within 24 hours."
            />
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F354D]">
                High Priority ({groups.highPriority.length})
              </h2>
            </div>
            <AdminGrievanceTable
              items={groups.highPriority}
              getDetailHref={detailHref}
              pageSize={5}
              emptyMessage="No additional high-priority open cases."
            />
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-800" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0F354D]">
                Sensitive / Policy-Protected ({groups.sensitive.length})
              </h2>
            </div>
            <AdminGrievanceTable
              items={groups.sensitive}
              getDetailHref={detailHref}
              pageSize={5}
              emptyMessage="No sensitive policy-protected cases in your scope."
            />
          </section>
        </div>
      )}
    </OfficerLayout>
  );
}
