import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  GitMerge,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type {
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  IncidentDetail,
} from '../../types/grievance';
import {
  ConfidenceBadge,
  RiskBadge,
  SensitiveLockBadge,
  StatusChip,
} from '../../components/common/StatusBadges';
import { AuditTrailTimeline } from '../../components/audit/AuditTrailTimeline';
import {
  AgentPipelineView,
  DuplicateClusterCard,
  ExplainabilityPanel,
  PrecedentEvidenceList,
} from '../../components/explainability/ExplainabilityWidgets';
import { SlaRiskCard } from '../../components/sla/SlaRiskCard';
import {
  Breadcrumbs,
  ConfirmationModal,
  EmptyState,
  ErrorState,
  GrievanceTimeline,
  LoadingSkeleton,
} from '../../components/ui';

export function OfficerGrievanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLanguage();

  const [item, setItem] = useState<GrievanceCase | null>(null);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [selectedDept, setSelectedDept] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<GrievanceStatus>('IN_PROGRESS');
  const [remarks, setRemarks] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [pendingModalAction, setPendingModalAction] = useState<{
    status: GrievanceStatus;
    title: string;
    tone: 'primary' | 'danger' | 'amber';
  } | null>(null);

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER']);
      const [detail, deptRows] = await Promise.all([
        grievanceService.getGrievanceByReference(id, role),
        grievanceService.listDepartments().catch(() => [] as DepartmentRecord[]),
      ]);
      setItem(detail);
      setDepartments(deptRows);
      if (detail) {
        setSelectedDept(detail.department_id ?? '');
        setSelectedStatus(detail.status);
        if (detail.root_incident_id) {
          const inc = await grievanceService
            .getIncidentById(detail.root_incident_id, role)
            .catch(() => null);
          setIncident(inc);
        } else {
          setIncident(null);
        }
      }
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
    void loadDetail();
    const onAuthChanged = () => void loadDetail();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const executeStatusUpdate = async (targetStatus: GrievanceStatus) => {
    if (!item) return;
    const trimmedRemarks = remarks.trim();
    if (trimmedRemarks.length < 3) {
      setActionError(t.officerPortal.remarksLabel);
      setPendingModalAction(null);
      return;
    }

    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const role = getEffectiveStaffRole(['OFFICER', 'SUPERVISOR']);
      const updated = await grievanceService.updateGrievanceStatus(
        item.grievance_id,
        targetStatus,
        selectedDept || undefined,
        item.department_id,
        trimmedRemarks,
        role
      );
      setItem(updated);
      setSelectedStatus(updated.status);
      setRemarks('');
      setActionSuccess(`${updated.public_reference} → ${updated.status}`);
      setPendingModalAction(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update grievance.');
      setPendingModalAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return <LoadingSkeleton variant="detail" />;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: t.portals.officer.name, to: '/officer/dashboard' },
            { label: t.portals.officer.nav.assigned, to: '/officer/assigned-grievances' },
            { label: id ?? 'Case' },
          ]}
        />
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void loadDetail()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'OFFICER' } })
            )
          }
        />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="space-y-4">
        <Breadcrumbs
          items={[
            { label: t.portals.officer.name, to: '/officer/dashboard' },
            { label: id ?? 'Not Found' },
          ]}
        />
        <EmptyState title={t.tracking.notFoundTitle} description={t.tracking.notFoundBody} />
      </div>
    );
  }

  const isResolveLockedByPolicy =
    item.sensitive || item.identity_hiding || item.policy.auto_close_blocked || item.status === 'HUMAN_REVIEW';

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.officer.name, to: '/officer/dashboard' },
          { label: t.portals.officer.nav.assigned, to: '/officer/assigned-grievances' },
          { label: item.public_reference },
        ]}
      />

      {/* Section 1: Case Overview Header */}
      <section className="midnights-hero rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-bold text-indigo-700 dark:text-violet-300">
                {item.public_reference}
              </span>
              <StatusChip status={item.status} />
              <RiskBadge band={item.sla_prediction.risk_band} />
              <ConfidenceBadge confidence={item.confidence} />
              {item.sensitive && <SensitiveLockBadge />}
            </div>
            <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {item.category_label}
            </h1>
            <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/80">
              {item.department_name} · {item.broad_location_taluka || 'Nanded'} ·{' '}
              {item.broad_location_locality || '—'} · {item.language.toUpperCase()}
            </p>
          </div>
          <div className="midnights-subcard rounded-xl px-4 py-2.5 text-xs space-y-1">
            <p>
              <span className="text-slate-500 dark:text-[#D8DCEB]/70">{t.tracking.summarySubmitted}: </span>
              <span className="font-semibold">{new Date(item.created_at).toLocaleString()}</span>
            </p>
            <p>
              <span className="text-slate-500 dark:text-[#D8DCEB]/70">{t.tracking.summaryDeadline}: </span>
              <span className="font-semibold">
                {item.due_at ? new Date(item.due_at).toLocaleString() : '—'}
              </span>
            </p>
            <p>
              <span className="text-slate-500 dark:text-[#D8DCEB]/70">Session: </span>
              <span className="font-mono">{item.complainant_display}</span>
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 columns: Sections 2-11 */}
        <div className="space-y-6 lg:col-span-8">
          {/* Section 2: Citizen Text */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.officerPortal.caseSections.citizenText}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="midnights-subcard rounded-xl p-3.5 text-xs">
                <p className="font-semibold uppercase tracking-wider text-slate-500 dark:text-[#D8DCEB]/70">
                  {t.intake.originalTextLabel}
                </p>
                <p className="mt-1.5 leading-relaxed text-[#0B1026] dark:text-[#F5F3FF]">
                  {item.original_text}
                </p>
              </div>
              <div className="midnights-subcard rounded-xl p-3.5 text-xs">
                <p className="font-semibold uppercase tracking-wider text-slate-500 dark:text-[#D8DCEB]/70">
                  {t.intake.normalisedTextLabel}
                </p>
                <p className="mt-1.5 leading-relaxed text-[#0B1026] dark:text-[#F5F3FF]">
                  {item.normalised_text || item.description}
                </p>
              </div>
            </div>
          </section>

          {/* Section 3: AI Classification & Explainability */}
          <ExplainabilityPanel data={item.explainability} />

          {/* Section 4: Deterministic Policy & Privacy */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
                {t.officerPortal.caseSections.policySafety}
              </h2>
              <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:border-violet-400/35 dark:bg-violet-500/20 dark:text-violet-200">
                {item.policy.decision}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/85">{item.policy.explanation}</p>
            <div className="flex flex-wrap gap-1.5">
              {item.policy.reason_codes.map((code) => (
                <span
                  key={code}
                  className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-800 dark:border-violet-400/25 dark:bg-[#0B1026] dark:text-violet-200"
                >
                  {code}
                </span>
              ))}
            </div>
          </section>

          {/* Section 5: SLA Prediction */}
          <SlaRiskCard prediction={item.sla_prediction} />

          {/* Section 6: RAG Precedents */}
          {item.precedents.length > 0 && <PrecedentEvidenceList precedents={item.precedents} />}

          {/* Section 7: Duplicate Candidates & Incident Cluster */}
          {(item.root_incident_id || item.duplicate_candidates.length > 0 || incident) && (
            <div className="space-y-3">
              <DuplicateClusterCard
                rootIncidentId={item.root_incident_id}
                candidates={item.duplicate_candidates}
              />
              {incident && (
                <section className="midnights-subcard rounded-2xl p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                      <GitMerge className="h-3.5 w-3.5 text-violet-500" />
                      {incident.incident_title}
                    </span>
                    <span className="font-mono text-[11px] text-indigo-700 dark:text-violet-300">
                      {incident.linked_references.length} {t.supervisor.linkedCountLabel}
                    </span>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Section 8: LangGraph Trace */}
          <AgentPipelineView
            steps={item.workflow_trace}
            langsmithUrl={item.langsmith_trace_url}
          />

          {/* Section 9: Status Timeline */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.officerPortal.caseSections.timeline}
            </h2>
            <GrievanceTimeline entries={item.status_history} dueAt={item.due_at} />
          </section>

          {/* Section 10: Simulated Notifications */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              <Bell className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
              {t.officerPortal.caseSections.notifications}
            </h2>
            {item.notifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
            ) : (
              <div className="space-y-2">
                {item.notifications.map((n) => (
                  <div key={n.notification_id} className="midnights-subcard rounded-xl p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold">{n.channel}</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                        {t.shell.simulatedTag}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-[#D8DCEB]">{n.payload_redacted}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 11: Audit Trail */}
          <AuditTrailTimeline events={item.audit_events} />
        </div>

        {/* Right 4 columns: Section 12 — Authorized Officer Action Panel */}
        <aside className="lg:col-span-4">
          <div className="midnights-hero sticky top-20 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.officerPortal.actionPanelTitle}
            </h2>

            {isResolveLockedByPolicy && (
              <div
                role="status"
                className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-900 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{t.officerPortal.sensitiveBlockedNotice}</span>
                </div>
              </div>
            )}

            {actionError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-400/35 dark:bg-rose-950/45 dark:text-rose-100"
              >
                {actionError}
              </div>
            )}
            {actionSuccess && (
              <div
                role="status"
                className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-200"
              >
                {actionSuccess}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D8DCEB]">
                {t.officerPortal.reassignDeptLabel}
              </label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white/95 px-3 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              >
                <option value="">{item.department_name || 'Unassigned'}</option>
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_id} — {d.department_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D8DCEB]">
                {t.officerPortal.newStatusLabel}
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as GrievanceStatus)}
                className="w-full rounded-xl border border-indigo-200 bg-white/95 px-3 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              >
                {(
                  [
                    'TRIAGED',
                    'ASSIGNED',
                    'IN_PROGRESS',
                    'WAITING_FOR_CITIZEN',
                    'HUMAN_REVIEW',
                    'RESOLVED',
                    'CLOSED',
                  ] as GrievanceStatus[]
                ).map((s) => (
                  <option
                    key={s}
                    value={s}
                    disabled={isResolveLockedByPolicy && (s === 'RESOLVED' || s === 'CLOSED')}
                  >
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D8DCEB]">
                {t.officerPortal.remarksLabel}
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={t.officerPortal.remarksPlaceholder}
                className="w-full rounded-xl border border-indigo-200 bg-white/95 px-3 py-2 text-xs text-[#0B1026] placeholder:text-slate-400 dark:border-violet-400/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              />
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void executeStatusUpdate(selectedStatus)}
              className="w-full rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-50 dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
            >
              {actionBusy ? t.common.loading : t.officerPortal.applyUpdateBtn}
            </button>

            <div className="space-y-2 border-t border-indigo-200/70 pt-3 dark:border-violet-400/20">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  setPendingModalAction({
                    status: 'WAITING_FOR_CITIZEN',
                    title: t.officerPortal.requestClarificationBtn,
                    tone: 'primary',
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-[#F5F3FF]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {t.officerPortal.requestClarificationBtn}
              </button>

              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  setPendingModalAction({
                    status: 'HUMAN_REVIEW',
                    title: t.officerPortal.escalateHumanBtn,
                    tone: 'amber',
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {t.officerPortal.escalateHumanBtn}
              </button>

              <button
                type="button"
                disabled={actionBusy || isResolveLockedByPolicy}
                onClick={() =>
                  setPendingModalAction({
                    status: 'RESOLVED',
                    title: t.officerPortal.markResolvedBtn,
                    tone: 'primary',
                  })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t.officerPortal.markResolvedBtn}
              </button>
            </div>
          </div>
        </aside>
      </div>

      <ConfirmationModal
        isOpen={Boolean(pendingModalAction)}
        title={pendingModalAction?.title ?? ''}
        description={`${item.public_reference} → ${pendingModalAction?.status ?? ''}`}
        confirmTone={pendingModalAction?.tone ?? 'primary'}
        busy={actionBusy}
        onConfirm={() => {
          if (pendingModalAction) {
            void executeStatusUpdate(pendingModalAction.status);
          }
        }}
        onClose={() => setPendingModalAction(null)}
      >
        <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/85">
          {remarks.trim().length >= 3 ? remarks.trim() : t.officerPortal.remarksLabel}
        </p>
      </ConfirmationModal>
    </div>
  );
}
