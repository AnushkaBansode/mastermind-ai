import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_ASSETS } from '../../constants/nandedMedia';
import {
  ApiError,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { HumanReviewTask } from '../../types/grievance';
import {
  ConfidenceBadge,
  RiskBadge,
  SensitiveLockBadge,
  SlaStateBadge,
  StatusChip,
} from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  ConfirmationModal,
  DateRangeFilter,
  EmptyState,
  ErrorState,
  FilterDropdown,
  KPIStatCard,
  LoadingSkeleton,
  SearchInput,
} from '../../components/ui';

type DecisionChoice = 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED';

export function HumanReviewDashboardPage() {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<HumanReviewTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [notesByReview, setNotesByReview] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [pendingDecision, setPendingDecision] = useState<{
    task: HumanReviewTask;
    decision: DecisionChoice;
  } | null>(null);
  const [pendingResolve, setPendingResolve] = useState<{
    task: HumanReviewTask;
    targetStatus: 'RESOLVED' | 'CLOSED';
  } | null>(null);

  const loadTasks = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
      const rows = await grievanceService.listHumanReviews(role);
      setTasks(rows);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setIsAuthError(true);
        setError(err.detail);
      } else {
        setError(err instanceof Error ? err.message : t.ui.endpointUnavailable);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTasks();
    const onAuthChanged = () => void loadTasks();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter === 'PENDING' && task.status !== 'PENDING') return false;
      if (statusFilter === 'DECIDED' && task.status === 'PENDING') return false;
      if (categoryFilter && task.category_label !== categoryFilter) return false;
      if (fromDate && task.created_at.slice(0, 10) < fromDate) return false;
      if (toDate && task.created_at.slice(0, 10) > toDate) return false;
      if (!q) return true;
      return (
        task.public_reference.toLowerCase().includes(q) ||
        task.category_label.toLowerCase().includes(q) ||
        task.ai_summary.toLowerCase().includes(q) ||
        (task.linked_case?.original_text.toLowerCase().includes(q) ?? false)
      );
    });
  }, [categoryFilter, fromDate, search, statusFilter, tasks, toDate]);

  const categoryOptions = Array.from(new Set(tasks.map((tItem) => tItem.category_label))).map(
    (c) => ({ value: c, label: c })
  );

  const pendingCount = tasks.filter((x) => x.status === 'PENDING').length;
  const sensitiveCount = tasks.filter((x) => x.policy.sensitive || x.policy.identity_hiding).length;
  const approvedCount = tasks.filter((x) => x.status === 'APPROVED').length;
  const infoReqCount = tasks.filter((x) => x.status === 'INFO_REQUESTED' || x.status === 'REASSIGNED').length;

  const confirmDecision = async () => {
    if (!pendingDecision) return;
    const { task, decision } = pendingDecision;
    setSubmittingId(task.review_id);
    setActionError(null);
    setFeedback(null);
    try {
      const role = getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
      const note = notesByReview[task.review_id] ?? '';
      const updated = await grievanceService.submitReviewDecision(task.review_id, decision, note, role);
      setTasks((prev) =>
        prev.map((item) =>
          item.review_id === updated.review_id
            ? { ...updated, linked_case: item.linked_case }
            : item
        )
      );
      setFeedback(`${t.reviewer.decisionRecordedPrefix} ${updated.public_reference} (${updated.status})`);
      setPendingDecision(null);
      // Re-fetch to sync linked_case status after review transition
      void loadTasks();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to record review decision.');
      setPendingDecision(null);
    } finally {
      setSubmittingId(null);
    }
  };

  const confirmPostApprovalResolve = async () => {
    if (!pendingResolve) return;
    const { task, targetStatus } = pendingResolve;
    setSubmittingId(task.review_id);
    setActionError(null);
    setFeedback(null);
    try {
      const role = getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
      const note =
        (notesByReview[task.review_id] ?? '').trim() ||
        `Post-approval resolution (${targetStatus}) recorded by Human Review Portal.`;
      const updatedCase = await grievanceService.updateGrievanceStatus(
        task.grievance_id,
        targetStatus,
        undefined,
        task.linked_case?.department_id,
        note,
        role
      );
      setFeedback(`${updatedCase.public_reference} → ${updatedCase.status}`);
      setPendingResolve(null);
      void loadTasks();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to resolve grievance.');
      setPendingResolve(null);
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.humanReview.name },
          { label: t.portals.humanReview.nav.dashboard },
        ]}
      />

      <header className="relative overflow-hidden rounded-3xl border border-slate-500/35 bg-[#0F1528] p-6 text-[#F5F3FF] space-y-4">
        <img
          src={NANDED_ASSETS.srtmuAdmin.src}
          alt={NANDED_ASSETS.srtmuAdmin.alt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B1026]/96 via-[#131A35]/90 to-[#171B3D]/92"
        />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              {t.portalHeroes.humanReviewHeading}
            </p>
            <h1 className="text-2xl font-bold text-[#F5F3FF]">
              {t.humanReviewPortal.dashboardTitle}
            </h1>
            <p className="text-sm text-[#D8DCEB]/85">
              {t.humanReviewPortal.dashboardSubtitle}
            </p>
          </div>
          <Link
            to="/human-review/sensitive-cases"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {t.portals.humanReview.nav.sensitive}
          </Link>
        </div>

        <div className="relative z-10 flex items-center gap-2 rounded-xl border border-violet-300/25 bg-[#0B1026]/75 px-3.5 py-2.5 text-xs text-violet-200">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{t.humanReviewPortal.unmaskedBanner}</span>
        </div>
      </header>

      {loading ? (
        <LoadingSkeleton variant="cards" />
      ) : error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void loadTasks()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'HUMAN_REVIEWER' } })
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPIStatCard
              label="Pending Human Review"
              value={pendingCount}
              tone="amber"
              icon={<UserCheck className="h-4 w-4" />}
              active={statusFilter === 'PENDING'}
              onClick={() => setStatusFilter(statusFilter === 'PENDING' ? '' : 'PENDING')}
            />
            <KPIStatCard
              label="Sensitive / Protected"
              value={sensitiveCount}
              tone="rose"
              icon={<ShieldAlert className="h-4 w-4" />}
            />
            <KPIStatCard
              label="Approved Routing"
              value={approvedCount}
              tone="emerald"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <KPIStatCard
              label="Reassigned / Info Requested"
              value={infoReqCount}
              tone="lavender"
              icon={<HelpCircle className="h-4 w-4" />}
            />
          </div>

          <div className="midnights-card rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <SearchInput value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
            <FilterDropdown
              label="Review Status"
              value={statusFilter}
              options={[
                { value: 'PENDING', label: 'Pending Review' },
                { value: 'DECIDED', label: 'Decided' },
              ]}
              onChange={setStatusFilter}
              allLabel={t.ui.allStatuses}
            />
            <FilterDropdown
              label="Category"
              value={categoryFilter}
              options={categoryOptions}
              onChange={setCategoryFilter}
              allLabel="All Categories"
            />
            <DateRangeFilter
              fromDate={fromDate}
              toDate={toDate}
              onFromChange={setFromDate}
              onToChange={setToDate}
            />
          </div>

          {feedback && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-200"
            >
              {feedback}
            </div>
          )}
          {actionError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900 dark:border-rose-400/35 dark:bg-rose-950/45 dark:text-rose-200"
            >
              {actionError}
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState title={t.ui.noMatches} />
          ) : (
            <div className="space-y-4">
              {filtered.map((task) => {
                const alreadyDecided = task.status !== 'PENDING';
                const linkedStatus = task.linked_case?.status;
                const canPostApprovalResolve =
                  task.status === 'APPROVED' &&
                  linkedStatus !== 'RESOLVED' &&
                  linkedStatus !== 'CLOSED';
                const busy = submittingId === task.review_id;

                return (
                  <article key={task.review_id} className="midnights-card rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-indigo-200/70 pb-3 dark:border-violet-400/20">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-indigo-700 dark:text-violet-300">
                            {task.public_reference}
                          </span>
                          <ConfidenceBadge confidence={task.confidence} />
                          {task.policy.auto_close_blocked && (
                            <SensitiveLockBadge label={t.reviewer.autoCloseBlockedBadge} />
                          )}
                          <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:border-violet-400/35 dark:bg-violet-500/20 dark:text-violet-200">
                            Review: {task.status}
                          </span>
                          {linkedStatus && <StatusChip status={linkedStatus} />}
                          {task.linked_case?.sla_prediction && (
                            <>
                              <RiskBadge band={task.linked_case.sla_prediction.risk_band} />
                              <SlaStateBadge
                                remainingHours={task.linked_case.sla_prediction.remaining_hours}
                                riskBand={task.linked_case.sla_prediction.risk_band}
                              />
                            </>
                          )}
                        </div>
                        <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                          {task.category_label}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/75">
                          {task.department_name} · {t.reviewer.maskedIdentityLabel}:{' '}
                          <span className="font-semibold">{task.masked_complainant_label}</span>
                        </p>
                      </div>

                      <Link
                        to={`/officer/grievance-details/${encodeURIComponent(task.public_reference)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-violet-400/30 dark:text-violet-300 dark:hover:bg-violet-500/15"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t.ui.viewDetails}
                      </Link>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="midnights-subcard rounded-xl p-3.5 text-xs space-y-1.5">
                        <p className="font-semibold uppercase tracking-wider text-slate-500 dark:text-[#D8DCEB]/70">
                          {t.intake.originalTextLabel}
                        </p>
                        <p className="leading-relaxed text-[#0B1026] dark:text-[#F5F3FF]">
                          {task.linked_case?.original_text || task.ai_summary}
                        </p>
                        {task.linked_case && (
                          <p className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                            {task.linked_case.broad_location_taluka || 'Nanded'} ·{' '}
                            {task.linked_case.broad_location_locality || 'Protected Location'}
                          </p>
                        )}
                      </div>

                      <div className="midnights-subcard rounded-xl p-3.5 text-xs space-y-2">
                        <p className="font-semibold uppercase tracking-wider text-slate-500 dark:text-[#D8DCEB]/70">
                          {t.reviewer.policyTriggersLabel}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {task.policy.reason_codes.map((code) => (
                            <span
                              key={code}
                              className="rounded border border-rose-300 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-800 dark:border-rose-400/35 dark:bg-rose-950/50 dark:text-rose-200"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                        <p className="text-slate-600 dark:text-[#D8DCEB]/80">
                          {task.policy.explanation}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D8DCEB]">
                        {t.reviewer.decisionNotesLabel}
                      </label>
                      <textarea
                        rows={2}
                        value={notesByReview[task.review_id] ?? task.decision_notes ?? ''}
                        disabled={alreadyDecided && !canPostApprovalResolve}
                        onChange={(e) =>
                          setNotesByReview((prev) => ({ ...prev, [task.review_id]: e.target.value }))
                        }
                        placeholder={t.reviewer.decisionNotesPlaceholder}
                        className="w-full rounded-xl border border-indigo-200 bg-white/95 px-3 py-2 text-xs text-[#0B1026] disabled:opacity-75 dark:border-violet-400/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
                      />
                    </div>

                    {alreadyDecided ? (
                      <div className="space-y-3">
                        <div className="midnights-subcard flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-[#D8DCEB]">
                            <ShieldCheck className="h-4 w-4 text-emerald-500" />
                            {t.humanReviewPortal.duplicateDecisionNote}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                            {task.reviewed_at ? new Date(task.reviewed_at).toLocaleString() : ''}
                          </span>
                        </div>

                        {canPostApprovalResolve && (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300/65 bg-emerald-50/75 p-3 dark:border-emerald-400/30 dark:bg-emerald-950/35">
                            <span className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                              {t.humanReviewPortal.approvedReadyHint}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setPendingResolve({ task, targetStatus: 'RESOLVED' })}
                                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {t.humanReviewPortal.resolvePostApprovalBtn}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setPendingResolve({ task, targetStatus: 'CLOSED' })}
                                className="rounded-xl border border-emerald-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 dark:bg-[#0B1026] dark:text-emerald-200"
                              >
                                {t.humanReviewPortal.closePostApprovalBtn}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingDecision({ task, decision: 'APPROVED' })}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {t.reviewer.approveBtn}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingDecision({ task, decision: 'REASSIGNED' })}
                          className="rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 dark:border-violet-400/35 dark:bg-[#171B3D] dark:text-[#F5F3FF]"
                        >
                          {t.reviewer.reassignBtn}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingDecision({ task, decision: 'INFO_REQUESTED' })}
                          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200"
                        >
                          {t.reviewer.requestInfoBtn}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmationModal
        isOpen={Boolean(pendingDecision)}
        title={pendingDecision ? `${pendingDecision.task.public_reference} · ${pendingDecision.decision}` : ''}
        description={t.humanReviewPortal.dashboardSubtitle}
        busy={Boolean(submittingId)}
        onConfirm={() => void confirmDecision()}
        onClose={() => setPendingDecision(null)}
      />

      <ConfirmationModal
        isOpen={Boolean(pendingResolve)}
        title={
          pendingResolve
            ? `${pendingResolve.task.public_reference} → ${pendingResolve.targetStatus}`
            : ''
        }
        description={t.humanReviewPortal.approvedReadyHint}
        busy={Boolean(submittingId)}
        onConfirm={() => void confirmPostApprovalResolve()}
        onClose={() => setPendingResolve(null)}
      />
    </div>
  );
}
