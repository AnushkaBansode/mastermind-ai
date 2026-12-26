import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Clock, Info, Layers, MapPin } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase, IncidentDetail } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { AdminPriorityBadge, AdminSlaBadge, AdminStatusBadge } from '../../components/admin/AdminBadges';

export function AdminIncidentDetailPage() {
  const { incidentId = '' } = useParams();
  const preview = useDevPreview();
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [linkedCases, setLinkedCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [inc, allCases] = preview.adapter
        ? await Promise.all([
            preview.adapter.getIncident(incidentId),
            preview.adapter.listGrievances(),
          ])
        : await Promise.all([
            grievanceService.getIncident(incidentId, 'SUPERVISOR'),
            grievanceService.listGrievances('SUPERVISOR').catch(() => [] as GrievanceCase[]),
          ]);
      setIncident(inc);
      if (inc) {
        const refSet = new Set(inc.linked_references.map((r) => r.toUpperCase()));
        setLinkedCases(
          allCases.filter(
            (c) => refSet.has(c.public_reference.toUpperCase()) || c.root_incident_id === inc.incident_id
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load incident details.');
    } finally {
      setLoading(false);
    }
  }, [incidentId, preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <AdminLayout
      title={incident ? incident.incident_id : 'Incident Detail'}
      subtitle={incident ? incident.incident_title : 'Coordinated multi-complaint inspection'}
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'Civic Incidents', to: `${preview.basePath}/admin/incidents` },
        { label: incidentId },
      ]}
    >
      <Link
        to={`${preview.basePath}/admin/incidents`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Civic Incident Command Centre</span>
      </Link>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      ) : !incident ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white p-10 text-center text-sm text-[#556977]">
          Incident &ldquo;{incidentId}&rdquo; not found.
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-[#0D9488]" aria-hidden="true" />
                <span className="font-mono text-base font-extrabold text-[#0D9488]">
                  {incident.incident_id}
                </span>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                  {incident.status}
                </span>
              </div>
              <span className="text-xs text-[#556977]">
                {new Date(incident.first_seen_at).toLocaleDateString()} –{' '}
                {new Date(incident.last_seen_at).toLocaleDateString()}
              </span>
            </div>
            <h2 className="mt-2 text-base font-bold text-[#0F354D]">{incident.incident_title}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#556977]">
              <MapPin className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>
                {[incident.broad_location_locality, incident.broad_location_taluka]
                  .filter(Boolean)
                  .join(', ') || 'Unspecified'}
              </span>
              <span>· {incident.linked_references.length} separate complaint(s) linked</span>
            </p>
          </section>

          <div className="flex items-start gap-2 rounded-2xl border border-[#CBD6DC] bg-white p-3.5 text-xs text-[#475569]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
            <p>
              Individual complaints below retain their original IDs, assignees, SLA clocks, and
              citizen histories.
            </p>
          </div>

          <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
            <h3 className="mb-4 text-sm font-bold text-[#0F354D]">
              Linked Individual Complaints ({linkedCases.length})
            </h3>
            {linkedCases.length === 0 ? (
              <p className="text-xs text-[#647885]">
                Referenced IDs: {incident.linked_references.join(', ') || 'None'}
              </p>
            ) : (
              <div className="space-y-3">
                {linkedCases.map((c) => (
                  <article
                    key={c.grievance_id}
                    className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#0F354D]">
                          {c.public_reference}
                        </span>
                        <AdminStatusBadge status={c.status} />
                        <AdminPriorityBadge urgency={c.urgency} />
                        <AdminSlaBadge
                          dueAt={c.due_at}
                          status={c.status}
                          remainingHours={c.sla_prediction?.remaining_hours ?? null}
                        />
                      </div>
                      <span className="text-[11px] text-[#556977]">
                        Owner: <strong>{c.assignee_id ?? 'Unassigned'}</strong> · {c.department_name}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#334A59]">{c.ai_summary || c.description}</p>
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#647885]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Submitted {new Date(c.created_at).toLocaleString()}</span>
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
