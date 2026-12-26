import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Bot, Clock, FileWarning, MapPin, ShieldAlert } from 'lucide-react';
import { grievanceService } from '../../services/grievanceService';
import { useDevPreview } from '../../dev/DevPreviewContext';
import type { GrievanceCase } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import {
  AdminPriorityBadge,
  AdminSlaBadge,
  AdminStatusBadge,
  ProvenanceTag,
} from '../../components/admin/AdminBadges';

export function DepartmentCaseDetailPage() {
  const { referenceId = '' } = useParams();
  const preview = useDevPreview();
  const [item, setItem] = useState<GrievanceCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = preview.adapter
        ? await preview.adapter.getGrievance(referenceId)
        : await grievanceService.getGrievanceForStaff(referenceId, 'SUPERVISOR');
      setItem(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load grievance details.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, referenceId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <DepartmentLayout
      title={item ? item.public_reference : 'Grievance Oversight Detail'}
      subtitle="Read-only supervisory inspection view with privacy masking."
    >
      <Link
        to={`${preview.basePath}/department/grievances`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7478] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to All Department Grievances</span>
      </Link>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      ) : !item ? (
        <div className="rounded-2xl border border-[#DDE3E6] bg-white p-10 text-center">
          <FileWarning className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[#0F354D]">Complaint not found</p>
        </div>
      ) : (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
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
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[#556977]">
              <MapPin className="h-3.5 w-3.5 text-[#0E7478]" aria-hidden="true" />
              <span>
                {item.identity_hiding
                  ? 'Location masked for privacy protection'
                  : [item.broad_location_locality, item.broad_location_taluka]
                      .filter(Boolean)
                      .join(', ') || 'Unspecified'}
              </span>
              <span>· Assignee: {item.assignee_id || 'Unassigned'}</span>
            </p>
          </section>

          {item.sensitive ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p>
                Protected record: complainant identity and sensitive text details are restricted
                under policy safeguards.
              </p>
            </div>
          ) : (
            <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#0F354D]">Original Complaint Summary</h3>
                <ProvenanceTag kind="verified_data" />
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#1A2B36]">
                {item.original_text || item.description}
              </p>
            </section>
          )}

          <section className="rounded-2xl border border-[#B7DDE0] bg-white p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#0F354D]">AI Routing &amp; SLA Context</h3>
              </div>
              <ProvenanceTag kind="ai_suggestion" />
            </div>
            <p className="text-xs leading-relaxed text-[#334A59]">
              {item.explainability.department_reason} {item.explainability.priority_sla_reason}
            </p>
          </section>

          <section className="rounded-2xl border border-[#DDE3E6] bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F354D]">Status History</h3>
            </div>
            {item.status_history.length === 0 ? (
              <p className="text-xs text-[#647885]">No timeline entries recorded.</p>
            ) : (
              <ol className="space-y-3 border-l-2 border-[#B7DDE0] pl-4 text-xs">
                {item.status_history.map((h, i) => (
                  <li key={`${h.timestamp}-${i}`} className="relative">
                    <span
                      className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#0E7478]"
                      aria-hidden="true"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminStatusBadge status={h.status} />
                      <span className="font-semibold text-[#0F354D]">{h.actor_type}</span>
                      <span className="text-[#647885]">{new Date(h.timestamp).toLocaleString()}</span>
                    </div>
                    {h.note ? <p className="mt-1 text-[#334A59]">{h.note}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </DepartmentLayout>
  );
}
