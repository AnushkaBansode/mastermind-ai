import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  EyeOff,
  FileText,
  History,
  Info,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type {
  AuditEvent,
  DepartmentRecord,
  GrievanceCase,
  HumanReviewTask,
} from '../../types/grievance';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';
import { ConfirmActionDialog } from '../../components/admin/ConfirmActionDialog';

type ReviewDecision = 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED';

export function HumanReviewCaseWorkspacePage() {
  const { reviewId = '' } = useParams();
  const preview = useDevPreview();

  const [task, setTask] = useState<HumanReviewTask | null>(null);
  const [grievance, setGrievance] = useState<GrievanceCase | null>(null);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [audits, setAudits] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reason, setReason] = useState('');
  const [reassignDept, setReassignDept] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<{
    decision: ReviewDecision;
    label: string;
    description: string;
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const reviews = preview.adapter
        ? await preview.adapter.listHumanReviews()
        : await grievanceService.listHumanReviews();
      const found = reviews.find((r) => r.review_id === reviewId) ?? null;
      setTask(found);
      if (found) {
        const [grv, depts, logs] = preview.adapter
          ? await Promise.all([
              preview.adapter.getGrievance(found.grievance_id),
              preview.adapter.listDepartments(),
              preview.adapter.listAuditLogs(found.public_reference),
            ])
          : await Promise.all([
              grievanceService
                .getGrievanceForStaff(found.grievance_id, 'HUMAN_REVIEWER')
                .catch(() => null),
              grievanceService.listDepartments().catch(() => [] as DepartmentRecord[]),
              grievanceService
                .listAuditLogs(found.grievance_id, 'HUMAN_REVIEWER', 40)
                .catch(() => [] as AuditEvent[]),
            ]);
        setGrievance(grv);
        setDepartments(depts);
        setAudits(logs);
        if (grv?.department_id) setReassignDept(grv.department_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load review workspace.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, reviewId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const requestDecision = (decision: ReviewDecision, label: string) => {
    setActionError(null);
    setActionSuccess(null);
    const cleaned = reason.trim();
    if (cleaned.length < 5) {
      setActionError('Please enter a documented reason (at least 5 characters) before recording this decision.');
      return;
    }
    if (decision === 'REASSIGNED' && !reassignDept) {
      setActionError('Select an authorised department to reassign this complaint.');
      return;
    }
    setPendingDecision({
      decision,
      label,
      description: `Record "${label}" for ${task?.public_reference} with reason: "${cleaned}". This action is permanent in the audit log.`,
    });
  };

  const confirmDecision = async () => {
    if (!task || !pendingDecision || submitting) return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const cleaned = reason.trim();
      if (pendingDecision.decision === 'REASSIGNED' && reassignDept) {
        if (preview.adapter) {
          await preview.adapter.assignGrievance(task.grievance_id, reassignDept, cleaned);
        } else {
          await grievanceService.assignGrievance(
            task.grievance_id,
            reassignDept,
            cleaned,
            undefined,
            'HUMAN_REVIEWER'
          );
        }
      }
      const updated = preview.adapter
        ? await preview.adapter.submitReviewDecision(task.review_id, pendingDecision.decision, cleaned)
        : await grievanceService.submitReviewDecision(task.review_id, pendingDecision.decision, cleaned);
      setTask(updated);
      setReason('');
      setActionSuccess(
        `Decision "${pendingDecision.decision}" recorded ${preview.adapter ? 'in demo preview memory' : 'on the backend'}.`
      );
      setPendingDecision(null);
      await loadWorkspace();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save review decision.');
      setPendingDecision(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <HumanReviewLayout
      title={task ? `Review: ${task.public_reference}` : 'Case Review Workspace'}
      subtitle="Structured sensitive-case evaluation with full privacy and auditability."
      breadcrumbs={[
        { label: 'Overview', to: `${preview.basePath}/human-review/dashboard` },
        { label: 'Sensitive Cases', to: `${preview.basePath}/human-review/sensitive-cases` },
        { label: task?.public_reference ?? reviewId },
      ]}
    >
      <Link
        to={`${preview.basePath}/human-review/sensitive-cases`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Sensitive Cases</span>
      </Link>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl bg-white" />
          <div className="h-64 animate-pulse rounded-2xl bg-white" />
        </div>
      ) : !task ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white p-10 text-center text-sm text-[#556977]">
          Review task &ldquo;{reviewId}&rdquo; not found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* 1. Complaint Overview */}
            <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F354D]">1. Complaint Overview</h2>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  Review Status: {task.status}
                </span>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#647885]">Complaint Reference</dt>
                  <dd className="font-mono font-bold text-[#0F354D]">{task.public_reference}</dd>
                </div>
                <div>
                  <dt className="text-[#647885]">Category &amp; Department</dt>
                  <dd className="font-semibold text-[#1A2B36]">
                    {grievance?.category_label ?? task.category_label} ·{' '}
                    {grievance?.department_name ?? task.department_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#647885]">Received</dt>
                  <dd className="text-[#1A2B36]">{new Date(task.created_at).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-[#647885]">Location (Policy Scoped)</dt>
                  <dd className="text-[#1A2B36]">
                    {task.policy.identity_hiding
                      ? 'Masked for identity protection'
                      : [grievance?.broad_location_locality, grievance?.broad_location_taluka]
                          .filter(Boolean)
                          .join(', ') || 'Not specified'}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-3.5 text-sm leading-relaxed text-[#1A2B36]">
                {grievance?.original_text ?? task.ai_summary}
              </div>
            </section>

            {/* 2. Identity & Privacy Protection */}
            <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-5">
              <div className="mb-2 flex items-center gap-2">
                <EyeOff className="h-4 w-4 text-amber-800" aria-hidden="true" />
                <h2 className="text-sm font-bold text-amber-950">2. Identity &amp; Privacy Protection</h2>
              </div>
              <p className="text-xs font-semibold text-amber-950">
                Displayed Identity: {task.masked_complainant_label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                Sensitive complaints are never automatically closed. Identity masking is enforced
                by backend policy; additional identity disclosure endpoints are intentionally not
                exposed in this interface.
              </p>
            </section>

            {/* 3. Why Did AI Flag This Case? */}
            <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">3. Why Did AI Flag This Case?</h2>
              </div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {task.policy.reason_codes.map((code) => (
                  <span
                    key={code}
                    className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-950"
                  >
                    {code}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-[#334A59]">{task.policy.explanation}</p>
              {task.confidence > 0 ? (
                <p className="mt-2 text-xs text-[#556977]">
                  Classification confidence reported by backend:{' '}
                  <strong className="text-[#0F354D]">{Math.round(task.confidence * 100)}%</strong>
                </p>
              ) : null}
            </section>

            {/* 4. AI Recommendation */}
            <section className="rounded-2xl border border-[#99D5CC] bg-white p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                  <h2 className="text-sm font-bold text-[#0F354D]">4. AI Recommendation</h2>
                </div>
                <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-800">
                  Advisory only · Not final
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#1A2B36]">{task.ai_summary}</p>
              <p className="mt-2 text-xs text-[#556977]">
                Suggested department:{' '}
                <strong className="text-[#0F354D]">
                  {grievance?.department_name ?? task.department_name}
                </strong>
                . AI cannot approve, reject, or close this record independently.
              </p>
            </section>

            {/* 5. Historical Evidence / Similar Cases */}
            <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">
                  5. Historical Evidence / Similar Cases
                </h2>
              </div>
              {grievance && grievance.precedents.length > 0 ? (
                <ul className="space-y-2.5 text-xs">
                  {grievance.precedents.map((p) => (
                    <li
                      key={p.historical_case_id}
                      className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-[#0F354D]">
                          {p.historical_case_id}
                        </span>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                          {Math.round(p.similarity_score * 100)}% similar · {p.outcome_status}
                        </span>
                      </div>
                      <p className="mt-1 text-[#334A59]">{p.resolution_summary}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-[#F8FAFB] p-4 text-xs text-[#647885]">
                  No historical RAG precedents returned for this case. No synthetic examples are
                  substituted.
                </p>
              )}
            </section>

            {/* Audit History */}
            <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">Case Audit Trail</h2>
              </div>
              {audits.length === 0 ? (
                <p className="text-xs text-[#647885]">No audit records returned yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {audits.map((evt) => (
                    <li
                      key={evt.event_id}
                      className="rounded-lg border border-[#EEF2F4] bg-[#F8FAFB] px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F354D]">{evt.action}</span>
                        <span className="text-[11px] text-[#647885]">
                          {evt.actor_type} ({evt.actor_id}) ·{' '}
                          {new Date(evt.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {evt.reasoning_summary ? (
                        <p className="mt-0.5 text-[#556977]">{evt.reasoning_summary}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* 6. Human Decision Panel */}
          <aside className="space-y-4">
            <section className="sticky top-24 rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-3 flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#0F354D]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">6. Human Decision Panel</h2>
              </div>

              {actionError ? (
                <div role="alert" className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                  {actionError}
                </div>
              ) : null}
              {actionSuccess ? (
                <div role="status" className="mb-3 flex items-start gap-2 rounded-xl border border-teal-300 bg-teal-50 p-3 text-xs text-teal-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{actionSuccess}</span>
                </div>
              ) : null}

              {task.decision_notes ? (
                <div className="mb-3 rounded-xl bg-[#F4F6F8] p-3 text-xs text-[#334A59]">
                  <p className="font-bold text-[#0F354D]">Previous Decision ({task.status})</p>
                  <p className="mt-1">{task.decision_notes}</p>
                  {task.reviewer_id ? (
                    <p className="mt-1 text-[11px] text-[#647885]">
                      By {task.reviewer_id}{' '}
                      {task.reviewed_at ? `· ${new Date(task.reviewed_at).toLocaleString()}` : ''}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-3">
                <div>
                  <label htmlFor="hr-reason" className="mb-1 block text-xs font-semibold text-[#0F354D]">
                    Documented Reason / Remarks (Required)
                  </label>
                  <textarea
                    id="hr-reason"
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Record why you approve, reassign, or request more details..."
                    className="w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] p-3 text-xs focus:border-[#0D9488] focus:bg-white focus:outline-none"
                  />
                </div>

                {departments.length > 0 ? (
                  <div>
                    <label htmlFor="hr-dept" className="mb-1 block text-xs font-semibold text-[#0F354D]">
                      Target Department (for Reassign)
                    </label>
                    <select
                      id="hr-dept"
                      value={reassignDept}
                      onChange={(e) => setReassignDept(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs"
                    >
                      <option value="">Select department...</option>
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
                  onClick={() => requestDecision('APPROVED', 'Approve AI Recommendation')}
                  className="min-h-[42px] w-full rounded-xl bg-[#0D9488] px-4 text-xs font-bold text-white hover:bg-[#0F766E] disabled:opacity-60"
                >
                  Approve AI Recommendation
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => requestDecision('REASSIGNED', 'Modify & Reassign Department')}
                  className="min-h-[40px] w-full rounded-xl bg-[#0F354D] px-4 text-xs font-bold text-white hover:bg-[#0B2A3E] disabled:opacity-60"
                >
                  Reassign / Modify Recommendation
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => requestDecision('INFO_REQUESTED', 'Request Additional Information')}
                  className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-white px-4 text-xs font-bold text-[#0F354D] hover:bg-[#F1F5F6] disabled:opacity-60"
                >
                  Request Additional Info
                </button>

                <div className="flex items-start gap-2 rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-3 text-[11px] text-[#556977]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F354D]" aria-hidden="true" />
                  <p>
                    Backend enum supports <code>APPROVED</code>, <code>REASSIGNED</code>, and{' '}
                    <code>INFO_REQUESTED</code>. A dedicated <code>REJECTED</code> decision value
                    requires a backend schema update.
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      )}

      <ConfirmActionDialog
        open={pendingDecision !== null}
        title={`Confirm: ${pendingDecision?.label ?? ''}`}
        description={pendingDecision?.description ?? ''}
        confirmLabel={pendingDecision?.label ?? 'Confirm'}
        busy={submitting}
        onConfirm={() => void confirmDecision()}
        onCancel={() => setPendingDecision(null)}
      />
    </HumanReviewLayout>
  );
}
