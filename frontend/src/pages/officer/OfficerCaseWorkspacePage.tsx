import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  FileWarning,
  Info,
  MapPin,
  Paperclip,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { grievanceService } from '../../services/grievanceService';
import { useDevPreview } from '../../dev/DevPreviewContext';
import type { DepartmentRecord, GrievanceCase, GrievanceStatus } from '../../types/grievance';
import { OfficerLayout } from '../../components/officer/OfficerLayout';
import {
  AdminPriorityBadge,
  AdminSlaBadge,
  AdminStatusBadge,
  ProvenanceTag,
} from '../../components/admin/AdminBadges';
import { ConfirmActionDialog } from '../../components/admin/ConfirmActionDialog';

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  targetStatus: GrievanceStatus;
  departmentId?: string;
  reason: string;
}

export function OfficerCaseWorkspacePage() {
  const { referenceId = '' } = useParams();
  const preview = useDevPreview();
  const [item, setItem] = useState<GrievanceCase | null>(null);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Action centre state
  const [nextStatus, setNextStatus] = useState<GrievanceStatus>('IN_PROGRESS');
  const [targetDept, setTargetDept] = useState<string>('');
  const [remarks, setRemarks] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const loadCase = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [found, depts] = preview.adapter
        ? await Promise.all([
            preview.adapter.getGrievance(referenceId),
            preview.adapter.listDepartments(),
          ])
        : await Promise.all([
            grievanceService.getGrievanceForStaff(referenceId, 'OFFICER'),
            grievanceService.listDepartments().catch(() => [] as DepartmentRecord[]),
          ]);
      setItem(found);
      setDepartments(depts);
      if (found) {
        setNextStatus(found.status === 'ASSIGNED' ? 'IN_PROGRESS' : found.status);
        setTargetDept(found.department_id ?? '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint record.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, referenceId]);

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  const executeTransition = async (cfg: PendingConfirm) => {
    if (!item || submitting) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = preview.adapter
        ? await preview.adapter.updateGrievanceStatus(
            item.grievance_id,
            cfg.targetStatus,
            cfg.departmentId || undefined,
            cfg.reason
          )
        : await grievanceService.updateGrievanceStatus(
            item.grievance_id,
            cfg.targetStatus,
            cfg.departmentId || undefined,
            cfg.reason
          );
      setItem(updated);
      setRemarks('');
      setActionSuccess(
        `${preview.adapter ? 'Action applied in demo preview memory' : 'Action confirmed by backend'}: status updated to ${updated.status}${
          cfg.departmentId ? ` (assigned to ${cfg.departmentId})` : ''
        }.`
      );
      setPendingConfirm(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Backend rejected the requested action.'
      );
      setPendingConfirm(null);
    } finally {
      setSubmitting(false);
    }
  };

  const requestAction = (
    statusToSet: GrievanceStatus,
    label: string,
    options?: { danger?: boolean; requireLongReason?: boolean; includeDept?: boolean }
  ) => {
    if (!item) return;
    setActionError(null);
    setActionSuccess(null);
    const cleaned = remarks.trim();
    if (options?.requireLongReason && cleaned.length < 10) {
      setActionError('Please enter a clear reason (at least 10 characters) before escalating.');
      return;
    }
    if (!options?.requireLongReason && cleaned.length < 3) {
      setActionError('Please enter brief officer remarks (at least 3 characters) to record this action.');
      return;
    }

    const deptChange =
      options?.includeDept && targetDept && targetDept !== item.department_id
        ? targetDept
        : undefined;

    setPendingConfirm({
      title: `Confirm: ${label}`,
      description: `This will update ${item.public_reference} to ${statusToSet}${
        deptChange ? ` and reassign to ${deptChange}` : ''
      } with your recorded remark: "${cleaned}".`,
      confirmLabel: label,
      danger: options?.danger,
      targetStatus: statusToSet,
      departmentId: deptChange,
      reason: cleaned,
    });
  };

  return (
    <OfficerLayout
      title={item ? item.public_reference : 'Complaint Workspace'}
      subtitle={item ? item.category_label : 'Detailed case inspection and authorized actions'}
    >
      <Link
        to={`${preview.basePath}/officer/grievances`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7478] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Work Queue</span>
      </Link>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-white" />
          <div className="h-64 animate-pulse rounded-2xl bg-white" />
        </div>
      ) : !item ? (
        <div className="rounded-2xl border border-[#DDE3E6] bg-white p-10 text-center">
          <FileWarning className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[#0F354D]">Complaint not found</p>
          <p className="mt-1 text-xs text-[#556977]">
            No authorized grievance matches reference &ldquo;{referenceId}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header summary strip */}
          <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-extrabold text-[#0E7478]">
                    {item.public_reference}
                  </span>
                  <AdminStatusBadge status={item.status} />
                  <AdminPriorityBadge urgency={item.urgency} />
                  <AdminSlaBadge
                    dueAt={item.due_at}
                    status={item.status}
                    remainingHours={item.sla_prediction?.remaining_hours ?? null}
                  />
                  {item.sensitive ? <ProvenanceTag kind="protected" /> : null}
                </div>
                <h2 className="mt-2 text-base font-bold text-[#0F354D]">
                  {item.category_label}
                  {item.subcategory_label ? ` — ${item.subcategory_label}` : ''}
                </h2>
              </div>
              <div className="text-right text-xs text-[#556977]">
                <p>Submitted: {fmtDateTime(item.created_at)}</p>
                <p className="mt-0.5">SLA Due: {fmtDateTime(item.due_at)}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E7ECEE] pt-4 text-xs sm:grid-cols-3">
              <div>
                <span className="font-semibold uppercase tracking-wider text-[#647885]">
                  Assigned Department
                </span>
                <p className="mt-0.5 font-semibold text-[#0F354D]">{item.department_name}</p>
              </div>
              <div>
                <span className="font-semibold uppercase tracking-wider text-[#647885]">
                  Location
                </span>
                <p className="mt-0.5 flex items-center gap-1 font-medium text-[#1A2B36]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0E7478]" aria-hidden="true" />
                  <span>
                    {item.identity_hiding
                      ? 'Masked for privacy protection'
                      : [item.broad_location_locality, item.broad_location_taluka]
                          .filter(Boolean)
                          .join(', ') || 'Not specified'}
                  </span>
                </p>
              </div>
              <div>
                <span className="font-semibold uppercase tracking-wider text-[#647885]">
                  Complainant Reference
                </span>
                <p className="mt-0.5 font-medium text-[#1A2B36]">
                  {item.identity_hiding
                    ? 'Identity Masked (Policy Protected)'
                    : item.complainant_display}
                </p>
              </div>
            </div>
          </section>

          {item.sensitive ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="leading-relaxed">
                <strong>Sensitive Policy Safeguards Active:</strong> Identity-hiding protections
                apply and automated closure is blocked. Follow authorized human-review procedures.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left 2 Columns: Verified Complaint, Explainable AI, Evidence, Timeline */}
            <div className="space-y-6 lg:col-span-2">
              {/* Original Citizen Complaint (ALWAYS preserved & never replaced by AI) */}
              <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F354D]">
                    Citizen&apos;s Original Description
                  </h3>
                  <ProvenanceTag kind="verified_data" />
                </div>
                <p className="whitespace-pre-line rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-4 text-sm leading-relaxed text-[#1A2B36]">
                  {item.original_text || item.description || 'No description text recorded.'}
                </p>
              </section>

              {/* Explainable AI Assistance */}
              <section className="rounded-2xl border border-[#B7DDE0] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#0F354D]">
                      Explainable AI Assistance
                    </h3>
                  </div>
                  <ProvenanceTag kind="ai_suggestion" />
                </div>
                <p className="mb-3 text-[11px] text-[#556977]">
                  AI outputs are advisory suggestions only. Final administrative decisions remain
                  the responsibility of authorized officers.
                </p>

                <div className="rounded-xl bg-[#EAF4F5]/60 p-3.5 text-xs leading-relaxed text-[#0F354D]">
                  <p className="font-bold">AI-Generated Summary</p>
                  <p className="mt-1">{item.ai_summary || 'AI summary unavailable for this record.'}</p>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E7ECEE] p-3">
                    <dt className="font-semibold text-[#647885]">Category Rationale</dt>
                    <dd className="mt-1 text-[#1A2B36]">{item.explainability.category_reason}</dd>
                  </div>
                  <div className="rounded-xl border border-[#E7ECEE] p-3">
                    <dt className="font-semibold text-[#647885]">Department Assignment</dt>
                    <dd className="mt-1 text-[#1A2B36]">{item.explainability.department_reason}</dd>
                  </div>
                  <div className="rounded-xl border border-[#E7ECEE] p-3">
                    <dt className="font-semibold text-[#647885]">Policy &amp; Sensitivity Check</dt>
                    <dd className="mt-1 text-[#1A2B36]">{item.explainability.sensitivity_reason}</dd>
                  </div>
                  <div className="rounded-xl border border-[#E7ECEE] p-3">
                    <dt className="font-semibold text-[#647885]">Priority &amp; SLA Context</dt>
                    <dd className="mt-1 text-[#1A2B36]">{item.explainability.priority_sla_reason}</dd>
                  </div>
                </dl>

                {/* SLA Risk Output */}
                {item.sla_prediction ? (
                  <div className="mt-4 rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F354D]">
                        SLA Risk Output ({item.sla_prediction.model_version})
                      </span>
                      <span className="rounded-full bg-[#0F354D] px-2 py-0.5 text-[10px] font-bold text-white">
                        {item.sla_prediction.risk_band}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#334A59]">
                      Suggested next step: {item.sla_prediction.recommended_action}
                    </p>
                    {item.sla_prediction.drivers?.length > 0 ? (
                      <p className="mt-1 text-[11px] text-[#647885]">
                        Drivers: {item.sla_prediction.drivers.join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Similar historical precedents if supplied by backend */}
                {item.precedents.length > 0 ? (
                  <div className="mt-4 space-y-2">
                    <p className="text-xs font-bold text-[#0F354D]">
                      Similar Historical Cases (Advisory Only)
                    </p>
                    {item.precedents.map((p) => (
                      <div key={p.historical_case_id} className="rounded-xl border border-[#E7ECEE] p-3 text-xs">
                        <div className="flex items-center justify-between font-semibold text-[#0F354D]">
                          <span className="font-mono">{p.historical_case_id}</span>
                          <span className="text-[#0E7478]">{Math.round(p.similarity_score * 100)}% match</span>
                        </div>
                        <p className="mt-1 text-[#556977]">{p.resolution_summary}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>

              {/* Evidence & Field Verification (honest integration status) */}
              <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
                <div className="flex items-center gap-2">
                  <Paperclip className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#0F354D]">
                    Evidence &amp; Field Verification
                  </h3>
                </div>
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] p-3.5 text-xs text-[#475569]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
                  <p className="leading-relaxed">
                    Attachment storage, officer photo upload, and field inspection GPS verification
                    endpoints are not yet exposed by the backend API. Record verified inspection
                    findings using the remarks field in the Action Centre until media endpoints are
                    deployed.
                  </p>
                </div>
              </section>

              {/* Chronological Case History & Audit Trail */}
              <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#0F354D]">Case History &amp; Audit Trail</h3>
                </div>

                {item.status_history.length === 0 && item.audit_events.length === 0 ? (
                  <p className="text-xs text-[#647885]">No timeline events recorded yet.</p>
                ) : (
                  <ol className="space-y-3 border-l-2 border-[#B7DDE0] pl-4">
                    {item.status_history.map((h, i) => (
                      <li key={`${h.timestamp}-${i}`} className="relative text-xs">
                        <span
                          className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#0E7478]"
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <AdminStatusBadge status={h.status} />
                          <span className="font-semibold text-[#0F354D]">{h.actor_type}</span>
                          <span className="text-[#647885]">{fmtDateTime(h.timestamp)}</span>
                        </div>
                        {h.note ? <p className="mt-1 text-[#334A59]">{h.note}</p> : null}
                      </li>
                    ))}
                  </ol>
                )}

                {item.audit_events.length > 0 ? (
                  <div className="mt-5 border-t border-[#E7ECEE] pt-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#647885]">
                      Audit Records ({item.audit_events.length})
                    </p>
                    <ul className="space-y-2 text-xs">
                      {item.audit_events.slice(0, 8).map((evt) => (
                        <li
                          key={evt.event_id}
                          className="rounded-lg border border-[#EEF2F4] bg-[#F8FAFB] px-3 py-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0F354D]">{evt.action}</span>
                            <span className="text-[11px] text-[#647885]">
                              {evt.actor_type} · {fmtDateTime(evt.timestamp)}
                            </span>
                          </div>
                          {evt.reasoning_summary ? (
                            <p className="mt-0.5 text-[#556977]">{evt.reasoning_summary}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            </div>

            {/* Right Column: Complaint Action Centre */}
            <aside className="space-y-4">
              <section className="sticky top-24 rounded-2xl border border-[#DDE3E6] bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#0F354D]">Complaint Action Centre</h3>
                  </div>
                  <ProvenanceTag kind="officer_decision" />
                </div>

                {actionError ? (
                  <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{actionError}</span>
                  </div>
                ) : null}

                {actionSuccess ? (
                  <div role="status" className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{actionSuccess}</span>
                  </div>
                ) : null}

                <div className="space-y-3">
                  <div>
                    <label htmlFor="officer-remarks" className="mb-1 block text-xs font-semibold text-[#0F354D]">
                      Officer Remarks / Action Reason
                    </label>
                    <textarea
                      id="officer-remarks"
                      rows={4}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Record investigation findings, clarification requested, or escalation reason..."
                      className="w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] p-3 text-xs text-[#1A2B36] focus:border-[#0E7478] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="officer-status-select" className="mb-1 block text-xs font-semibold text-[#0F354D]">
                      Target Status
                    </label>
                    <select
                      id="officer-status-select"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as GrievanceStatus)}
                      className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
                    >
                      <option value="ASSIGNED">Assigned (Acknowledge)</option>
                      <option value="IN_PROGRESS">In Progress (Investigation)</option>
                      <option value="WAITING_FOR_CITIZEN">Waiting for Citizen Info</option>
                      <option value="HUMAN_REVIEW">Escalate to Human Review</option>
                      <option value="RESOLVED">Resolved</option>
                    </select>
                  </div>

                  {departments.length > 0 ? (
                    <div>
                      <label htmlFor="officer-dept-select" className="mb-1 block text-xs font-semibold text-[#0F354D]">
                        Department Assignment (Optional)
                      </label>
                      <select
                        id="officer-dept-select"
                        value={targetDept}
                        onChange={(e) => setTargetDept(e.target.value)}
                        className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
                      >
                        <option value="">Keep current department</option>
                        {departments.map((d) => (
                          <option key={d.department_id} value={d.department_id}>
                            {d.department_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      requestAction(nextStatus, 'Update Status', {
                        includeDept: true,
                        requireLongReason: nextStatus === 'HUMAN_REVIEW',
                      })
                    }
                    className="min-h-[42px] w-full rounded-xl bg-[#0E7478] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B5D60] disabled:opacity-60"
                  >
                    Apply Status Update
                  </button>

                  <div className="grid grid-cols-1 gap-2 border-t border-[#E7ECEE] pt-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => requestAction('IN_PROGRESS', 'Start Investigation')}
                      className="min-h-[38px] w-full rounded-xl border border-[#0E7478]/40 bg-[#EAF4F5] px-3 text-xs font-semibold text-[#0E7478] hover:bg-[#DCEEEF] disabled:opacity-60"
                    >
                      Acknowledge &amp; Start Investigation
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        requestAction('WAITING_FOR_CITIZEN', 'Request Citizen Information')
                      }
                      className="min-h-[38px] w-full rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6] disabled:opacity-60"
                    >
                      Request Additional Info
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        requestAction('HUMAN_REVIEW', 'Escalate Case', {
                          danger: true,
                          requireLongReason: true,
                        })
                      }
                      className="min-h-[38px] w-full rounded-xl border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                    >
                      Escalate with Mandatory Reason
                    </button>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </div>
      )}

      <ConfirmActionDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        danger={pendingConfirm?.danger}
        busy={submitting}
        onConfirm={() => {
          if (pendingConfirm) void executeTransition(pendingConfirm);
        }}
        onCancel={() => setPendingConfirm(null)}
      />
    </OfficerLayout>
  );
}
