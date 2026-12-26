import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, EyeOff, Search, ShieldAlert } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { isApproachingSla, isOverdue } from '../../services/adminAnalytics';
import type { GrievanceCase, HumanReviewTask } from '../../types/grievance';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';
import { AdminPriorityBadge, AdminSlaBadge } from '../../components/admin/AdminBadges';

export function HumanReviewSensitiveCasesPage() {
  const preview = useDevPreview();
  const [tasks, setTasks] = useState<HumanReviewTask[]>([]);
  const [caseMap, setCaseMap] = useState<Map<string, GrievanceCase>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'PENDING' | 'REVIEWED'>('PENDING');
  const [sensitivityFilter, setSensitivityFilter] = useState<'all' | 'sensitive' | 'policy'>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'oldest' | 'deadline'>('priority');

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
      setError(err instanceof Error ? err.message : 'Unable to fetch sensitive cases.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    let list = tasks;
    if (statusFilter === 'PENDING') list = list.filter((t) => t.status === 'PENDING');
    if (statusFilter === 'REVIEWED') list = list.filter((t) => t.status !== 'PENDING');
    if (sensitivityFilter === 'sensitive') list = list.filter((t) => t.policy.sensitive);
    if (sensitivityFilter === 'policy') list = list.filter((t) => !t.policy.sensitive);

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.public_reference.toLowerCase().includes(q) ||
          t.category_label.toLowerCase().includes(q) ||
          t.policy.reason_codes.some((code) => code.toLowerCase().includes(q))
      );
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return Date.parse(a.created_at) - Date.parse(b.created_at);
      if (sortBy === 'deadline') {
        const ga = caseMap.get(a.grievance_id)?.due_at;
        const gb = caseMap.get(b.grievance_id)?.due_at;
        return (ga ? Date.parse(ga) : Number.MAX_SAFE_INTEGER) - (gb ? Date.parse(gb) : Number.MAX_SAFE_INTEGER);
      }
      const aScore = (a.policy.sensitive ? 0 : 2) + (caseMap.get(a.grievance_id)?.urgency === 'high' ? 0 : 1);
      const bScore = (b.policy.sensitive ? 0 : 2) + (caseMap.get(b.grievance_id)?.urgency === 'high' ? 0 : 1);
      return aScore - bScore;
    });
  }, [tasks, statusFilter, sensitivityFilter, query, sortBy, caseMap]);

  return (
    <HumanReviewLayout
      title="Sensitive Cases"
      subtitle="Searchable queue of sensitive and policy-flagged cases awaiting authorised review."
      breadcrumbs={[
        { label: 'Overview', to: `${preview.basePath}/human-review/dashboard` },
        { label: 'Sensitive Cases' },
      ]}
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE2E6] bg-white p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search complaint ID, category, or policy trigger code..."
            aria-label="Search sensitive cases"
            className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] pl-9 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'PENDING' | 'REVIEWED')}
            aria-label="Filter by review status"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium"
          >
            <option value="PENDING">Pending Review</option>
            <option value="REVIEWED">Already Reviewed</option>
            <option value="all">All Statuses</option>
          </select>
          <select
            value={sensitivityFilter}
            onChange={(e) => setSensitivityFilter(e.target.value as 'all' | 'sensitive' | 'policy')}
            aria-label="Filter by sensitivity type"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium"
          >
            <option value="all">All Flag Types</option>
            <option value="sensitive">Sensitive / Identity Protected</option>
            <option value="policy">Policy / Escalation Review</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'priority' | 'oldest' | 'deadline')}
            aria-label="Sort review queue"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium"
          >
            <option value="priority">Sort: Priority &amp; Sensitivity</option>
            <option value="oldest">Sort: Oldest Waiting</option>
            <option value="deadline">Sort: SLA Deadline</option>
          </select>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#556977]">
            No review cases match the current filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((task) => {
            const g = caseMap.get(task.grievance_id);
            const slaWarning = g && (isOverdue(g) || isApproachingSla(g));
            return (
              <article
                key={task.review_id}
                className={`rounded-2xl border bg-white p-5 ${
                  task.policy.sensitive ? 'border-amber-300' : 'border-[#DCE2E6]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-[#0F354D]">
                        {task.public_reference}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          task.status === 'PENDING'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-teal-100 text-teal-900'
                        }`}
                      >
                        {task.status}
                      </span>
                      {g ? <AdminPriorityBadge urgency={g.urgency} /> : null}
                      {task.policy.sensitive ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <EyeOff className="h-3 w-3" aria-hidden="true" />
                          Protected
                        </span>
                      ) : null}
                      {slaWarning ? (
                        <AdminSlaBadge
                          dueAt={g!.due_at}
                          status={g!.status}
                          remainingHours={g!.sla_prediction?.remaining_hours ?? null}
                        />
                      ) : null}
                    </div>
                    <p className="text-xs font-semibold text-[#1A2B36]">{task.category_label}</p>
                    <p className="text-xs text-[#556977]">
                      Flags:{' '}
                      <span className="font-mono text-[#0F354D]">
                        {task.policy.reason_codes.join(', ') || 'POLICY_GATE'}
                      </span>{' '}
                      · Received {new Date(task.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Link
                    to={`${preview.basePath}/human-review/cases/${encodeURIComponent(task.review_id)}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F354D] px-4 text-xs font-semibold text-white hover:bg-[#0B2A3E]"
                  >
                    <span>Open Review Workspace</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </HumanReviewLayout>
  );
}
