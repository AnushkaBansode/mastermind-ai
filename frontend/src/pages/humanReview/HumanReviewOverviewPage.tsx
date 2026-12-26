import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  EyeOff,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { isApproachingSla, isOverdue } from '../../services/adminAnalytics';
import type { GrievanceCase, HumanReviewTask } from '../../types/grievance';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';
import { AdminPriorityBadge, AdminSlaBadge } from '../../components/admin/AdminBadges';

export function HumanReviewOverviewPage() {
  const preview = useDevPreview();
  const [tasks, setTasks] = useState<HumanReviewTask[]>([]);
  const [caseMap, setCaseMap] = useState<Map<string, GrievanceCase>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reviews, grievances] = preview.adapter
        ? await Promise.all([
            preview.adapter.listHumanReviews(),
            preview.adapter.listGrievances(),
          ])
        : await Promise.all([
            grievanceService.listHumanReviews(),
            grievanceService.listGrievances('HUMAN_REVIEWER').catch(() => [] as GrievanceCase[]),
          ]);
      setTasks(reviews);
      setCaseMap(new Map(grievances.map((g) => [g.grievance_id, g])));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load human review queue.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const pending = tasks.filter((t) => t.status === 'PENDING');
    const highPrioritySensitive = pending.filter((t) => {
      const g = caseMap.get(t.grievance_id);
      return t.policy.sensitive && (!g || g.urgency === 'high');
    });
    const approaching = pending.filter((t) => {
      const g = caseMap.get(t.grievance_id);
      return g ? isApproachingSla(g) || isOverdue(g) : false;
    });
    const aged = pending.filter((t) => Date.now() - Date.parse(t.created_at) > 48 * 3_600_000);
    const reviewed = tasks.filter((t) => t.status !== 'PENDING');
    return {
      awaiting: pending.length,
      highPrioritySensitive: highPrioritySensitive.length,
      approachingSla: approaching.length,
      aged: aged.length,
      recentlyReviewed: reviewed.length,
    };
  }, [tasks, caseMap]);

  const priorityQueue = useMemo(() => {
    return tasks
      .filter((t) => t.status === 'PENDING')
      .sort((a, b) => {
        const aSens = a.policy.sensitive ? 0 : 1;
        const bSens = b.policy.sensitive ? 0 : 1;
        if (aSens !== bSens) return aSens - bSens;
        return Date.parse(a.created_at) - Date.parse(b.created_at);
      })
      .slice(0, 6);
  }, [tasks]);

  return (
    <HumanReviewLayout
      title="Human Review Overview"
      subtitle="Privacy-first review desk for sensitive and policy-flagged grievances."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#556977]">
          AI cannot approve, reject, resolve, or close sensitive cases. All decisions require an
          authorised human reviewer.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link
            to={`${preview.basePath}/human-review/sensitive-cases`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F354D] px-4 text-xs font-semibold text-white hover:bg-[#0B2A3E]"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Open Sensitive Cases</span>
          </Link>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* 5 Focused Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryCard label="Awaiting Review" value={stats.awaiting} loading={loading} tone="amber" icon={ShieldAlert} />
        <SummaryCard label="High-Priority Sensitive" value={stats.highPrioritySensitive} loading={loading} tone="red" icon={AlertCircle} />
        <SummaryCard label="Nearing SLA Deadline" value={stats.approachingSla} loading={loading} tone="blue" icon={Clock} />
        <SummaryCard label="Pending > 48 Hours" value={stats.aged} loading={loading} tone="amber" icon={Clock} />
        <SummaryCard label="Reviewed Cases" value={stats.recentlyReviewed} loading={loading} tone="teal" icon={CheckCircle2} />
      </div>

      {/* Priority Review Queue */}
      <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0F354D]">Priority Review Queue</h2>
            <p className="text-xs text-[#556977]">
              Ordered by sensitivity safeguards first, then oldest waiting time.
            </p>
          </div>
          <Link
            to={`${preview.basePath}/human-review/sensitive-cases`}
            className="text-xs font-semibold text-[#0D9488] hover:underline"
          >
            View all cases →
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((k) => (
              <div key={k} className="h-24 animate-pulse rounded-xl bg-[#F1F5F6]" />
            ))}
          </div>
        ) : priorityQueue.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl bg-[#F8FAFB] py-10 text-center">
            <CheckCircle2 className="h-7 w-7 text-teal-600" aria-hidden="true" />
            <p className="mt-2 text-xs font-medium text-[#556977]">
              No pending cases currently await human review.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {priorityQueue.map((task) => {
              const g = caseMap.get(task.grievance_id);
              return (
                <li
                  key={task.review_id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    task.policy.sensitive
                      ? 'border-amber-300 bg-amber-50/40 hover:border-amber-400'
                      : 'border-[#DCE2E6] bg-white hover:border-[#94A3B8]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-[#0F354D]">
                          {task.public_reference}
                        </span>
                        {g ? <AdminPriorityBadge urgency={g.urgency} /> : null}
                        {task.policy.sensitive ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                            Sensitive · Auto-close blocked
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs font-semibold text-[#1A2B36]">{task.category_label}</p>
                      <p className="text-xs text-[#556977]">
                        Why flagged: {task.policy.reason_codes.join(', ') || 'Policy gate'} · Received{' '}
                        {new Date(task.created_at).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      {g ? (
                        <AdminSlaBadge
                          dueAt={g.due_at}
                          status={g.status}
                          remainingHours={g.sla_prediction?.remaining_hours ?? null}
                        />
                      ) : null}
                      <Link
                        to={`${preview.basePath}/human-review/cases/${encodeURIComponent(task.review_id)}`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#0F354D] px-3.5 text-xs font-semibold text-white hover:bg-[#0B2A3E]"
                      >
                        <span>Review Case</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </HumanReviewLayout>
  );
}

function SummaryCard({
  label,
  value,
  loading,
  tone,
  icon: Icon,
}: {
  label: string;
  value: number;
  loading: boolean;
  tone: 'amber' | 'red' | 'blue' | 'teal';
  icon: typeof ShieldAlert;
}) {
  const styles = {
    amber: 'bg-amber-100 text-amber-900',
    red: 'bg-red-100 text-red-800',
    blue: 'bg-blue-100 text-blue-800',
    teal: 'bg-teal-100 text-teal-800',
  };
  return (
    <div className="rounded-2xl border border-[#DCE2E6] bg-white p-4">
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#556977]">
          {label}
        </span>
        <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${styles[tone]}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 h-7 w-10 animate-pulse rounded bg-[#E7ECEE]" />
      ) : (
        <p className="mt-2 text-2xl font-extrabold text-[#0F354D]">{value}</p>
      )}
    </div>
  );
}
