import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { isApproachingSla, isOverdue } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { OfficerLayout } from '../../components/officer/OfficerLayout';
import {
  AdminPriorityBadge,
  AdminSlaBadge,
  AdminStatusBadge,
} from '../../components/admin/AdminBadges';

export function OfficerOverviewPage() {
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
      // Client-side narrowing when actor carries department_id (backend row-level enforcement pending)
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId || r.assignee_id === user.actorId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned grievances.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.actorId, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const pending = cases.filter((c) =>
      ['DRAFT', 'SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(c.status)
    ).length;
    const inProgress = cases.filter((c) =>
      ['IN_PROGRESS', 'WAITING_FOR_CITIZEN', 'HUMAN_REVIEW'].includes(c.status)
    ).length;
    const resolved = cases.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length;
    const highPriority = cases.filter(
      (c) => c.urgency === 'high' && c.status !== 'RESOLVED' && c.status !== 'CLOSED'
    ).length;
    const overdue = cases.filter(isOverdue).length;
    return { total: cases.length, pending, inProgress, resolved, highPriority, overdue };
  }, [cases]);

  const urgentQueue = useMemo(() => {
    return cases
      .filter((c) => isOverdue(c) || isApproachingSla(c) || (c.urgency === 'high' && !['RESOLVED', 'CLOSED'].includes(c.status)))
      .slice(0, 5);
  }, [cases]);

  const recentlyUpdated = useMemo(() => {
    return [...cases]
      .sort((a, b) => {
        const at = a.status_history.at(-1)?.timestamp ?? a.created_at;
        const bt = b.status_history.at(-1)?.timestamp ?? b.created_at;
        return Date.parse(bt) - Date.parse(at);
      })
      .slice(0, 5);
  }, [cases]);

  const workloadPct = (count: number) =>
    stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;

  return (
    <OfficerLayout
      title="Officer Overview"
      subtitle={
        preview.adapter
          ? `${preview.adapter.actorId} · ${preview.adapter.departmentName}`
          : `${user?.actorId ?? 'Officer'}${user?.departmentId ? ` · Department ${user.departmentId}` : ''}`
      }
    >
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#556977]">
          Operational summary built from live backend grievance records.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link
            to={`${preview.basePath}/officer/grievances`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0E7478] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5D60]"
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Work Queue</span>
          </Link>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <p className="font-semibold">Unable to load officer workload</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      ) : null}

      {/* 5 Actionable KPIs — unified semantic tones */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <KpiCard label="Assigned Cases" value={stats.total} loading={loading} icon={ClipboardList} tone="navy" />
        <KpiCard label="Pending" value={stats.pending} loading={loading} icon={Clock} tone="amber" />
        <KpiCard label="In Progress" value={stats.inProgress} loading={loading} icon={RefreshCw} tone="blue" />
        <KpiCard label="High Priority" value={stats.highPriority} loading={loading} icon={AlertTriangle} tone="amber" />
        <KpiCard label="Overdue" value={stats.overdue} loading={loading} icon={AlertCircle} tone="red" />
      </div>

      {/* Urgent attention + Recently updated */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F354D]">Needs Immediate Attention</h2>
              <p className="text-xs text-[#556977]">Overdue, approaching SLA, or high-priority open cases.</p>
            </div>
            <Link to={`${preview.basePath}/officer/priority`} className="text-xs font-semibold text-[#0E7478] hover:underline">
              View all
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-14 animate-pulse rounded-xl bg-[#F1F5F6]" />
              ))}
            </div>
          ) : urgentQueue.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl bg-[#F8FAFB] py-8 text-center">
              <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-[#556977]">
                No overdue or urgent open cases right now.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F4]">
              {urgentQueue.map((c) => (
                <li key={c.grievance_id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`${preview.basePath}/officer/grievances/${encodeURIComponent(c.public_reference)}`}
                    className="group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0E7478] group-hover:underline">
                          {c.public_reference}
                        </span>
                        <AdminPriorityBadge urgency={c.urgency} />
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-[#0F354D]">
                        {c.category_label}
                      </p>
                    </div>
                    <AdminSlaBadge
                      dueAt={c.due_at}
                      status={c.status}
                      remainingHours={c.sla_prediction?.remaining_hours ?? null}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0F354D]">Recently Updated</h2>
              <p className="text-xs text-[#556977]">Latest activity across your authorized grievances.</p>
            </div>
            <Link to={`${preview.basePath}/officer/grievances`} className="text-xs font-semibold text-[#0E7478] hover:underline">
              Work queue
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-14 animate-pulse rounded-xl bg-[#F1F5F6]" />
              ))}
            </div>
          ) : recentlyUpdated.length === 0 ? (
            <div className="rounded-xl bg-[#F8FAFB] py-8 text-center text-xs text-[#647885]">
              No grievances available in your queue.
            </div>
          ) : (
            <ul className="divide-y divide-[#EEF2F4]">
              {recentlyUpdated.map((c) => (
                <li key={c.grievance_id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`${preview.basePath}/officer/grievances/${encodeURIComponent(c.public_reference)}`}
                    className="group flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-xs font-bold text-[#0F354D] group-hover:text-[#0E7478]">
                        {c.public_reference}
                      </span>
                      <p className="mt-0.5 truncate text-xs text-[#556977]">{c.category_label}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <AdminStatusBadge status={c.status} />
                      <ArrowRight className="h-3.5 w-3.5 text-[#9AB0BC]" aria-hidden="true" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Non-gamified Personal Workload Summary — aligned semantic palette */}
      <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
        <h2 className="text-sm font-bold text-[#0F354D]">Personal Workload Snapshot</h2>
        <p className="mt-0.5 text-xs text-[#556977]">
          Compact operational distribution of your assigned caseload (Pending = Amber, In Progress = Blue, Resolved = Teal, Overdue = Red).
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Pending Action', count: stats.pending, color: '#D97706', to: `${preview.basePath}/officer/grievances` },
            { label: 'In Progress', count: stats.inProgress, color: '#2563EB', to: `${preview.basePath}/officer/grievances` },
            { label: 'Resolved / Closed', count: stats.resolved, color: '#0D9488', to: `${preview.basePath}/officer/history` },
            { label: 'Overdue', count: stats.overdue, color: '#DC2626', to: `${preview.basePath}/officer/priority` },
          ].map((row) => (
            <Link
              key={row.label}
              to={row.to}
              className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-3.5 transition-colors hover:border-[#94A3B8]"
            >
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[#334A59]">{row.label}</span>
                <span className="font-bold text-[#0F354D]">
                  {row.count} ({workloadPct(row.count)}%)
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8EC]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${workloadPct(row.count)}%`, backgroundColor: row.color }}
                />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </OfficerLayout>
  );
}

function KpiCard({
  label,
  value,
  loading,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  loading: boolean;
  icon: typeof ClipboardList;
  tone: 'navy' | 'blue' | 'amber' | 'red';
}) {
  const toneStyles: Record<typeof tone, string> = {
    navy: 'bg-slate-100 text-[#0F354D]',
    blue: 'bg-blue-100 text-blue-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-red-100 text-red-800',
  };
  return (
    <div className="rounded-2xl border border-[#DDE3E6] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#556977]">
          {label}
        </span>
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${toneStyles[tone]}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 h-7 w-12 animate-pulse rounded bg-[#E7ECEE]" />
      ) : (
        <p className="mt-2 text-2xl font-extrabold text-[#0F354D]">{value}</p>
      )}
    </div>
  );
}
