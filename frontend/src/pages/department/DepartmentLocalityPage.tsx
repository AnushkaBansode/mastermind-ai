import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Bot, Info, MapPin } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { buildLocalityIntelligence } from '../../services/adminAnalytics';
import type { GrievanceCase, IncidentClusterSummary } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';

export function DepartmentLocalityPage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [incidents, setIncidents] = useState<IncidentClusterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, dash] = preview.adapter
        ? await Promise.all([
            preview.adapter.listGrievances(),
            preview.adapter.getSupervisorDashboard(),
          ])
        : await Promise.all([
            grievanceService.listGrievances('SUPERVISOR'),
            grievanceService.getSupervisorDashboard().catch(() => null),
          ]);
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId)
          : rows;
      setCases(scoped);
      setIncidents(dash?.incidents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load locality intelligence.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const localityRows = useMemo(() => buildLocalityIntelligence(cases), [cases]);
  const hiddenCount = useMemo(() => cases.filter((c) => c.identity_hiding).length, [cases]);

  return (
    <DepartmentLayout
      title="Nanded Locality Intelligence"
      subtitle="Aggregated taluka, locality, and recurring incident patterns from verified grievance records."
    >
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-4 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p className="leading-relaxed">
          Derived strictly from non-masked location fields submitted in live grievances. No
          synthetic ward boundaries, invented coordinates, or unverified locality lists are used.
          {hiddenCount > 0 ? (
            <>
              {' '}
              <strong>{hiddenCount}</strong> identity-protected case
              {hiddenCount === 1 ? ' is' : 's are'} excluded from locality aggregation for privacy.
            </>
          ) : null}
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Locality Table */}
      <section className="overflow-hidden rounded-2xl border border-[#DDE3E6] bg-white">
        <div className="border-b border-[#E7ECEE] px-5 py-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F354D]">Locality &amp; Taluka Distribution</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#556977]">
            Verified broad location counts and leading complaint categories.
          </p>
        </div>

        {loading ? (
          <div className="p-5">
            <div className="h-40 animate-pulse rounded-xl bg-[#F1F5F6]" />
          </div>
        ) : localityRows.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-[#647885]">
            No non-masked locality records available yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                <tr>
                  <th className="px-5 py-3">Locality / Village</th>
                  <th className="px-5 py-3">Taluka</th>
                  <th className="px-5 py-3">Total Reports</th>
                  <th className="px-5 py-3">Unresolved</th>
                  <th className="px-5 py-3">Top Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F4]">
                {localityRows.map((row) => (
                  <tr key={`${row.taluka}-${row.locality}`} className="hover:bg-[#F8FAFB]">
                    <td className="px-5 py-3 font-semibold text-[#0F354D]">{row.locality}</td>
                    <td className="px-5 py-3 text-[#334A59]">{row.taluka}</td>
                    <td className="px-5 py-3 font-bold text-[#0E7478]">{row.count}</td>
                    <td className={`px-5 py-3 font-semibold ${row.unresolved > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                      {row.unresolved}
                    </td>
                    <td className="px-5 py-3 text-[#334A59]">{row.topCategory}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recurring Incident Clusters (AI-identified vs Verified) */}
      <section className="rounded-2xl border border-[#B7DDE0] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F354D]">
              Recurring Grievance Clusters (Advisory Pattern Detection)
            </h2>
          </div>
          <span className="rounded-md border border-[#B7DDE0] bg-[#EAF4F5] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0E7478]">
            AI-identified pattern
          </span>
        </div>
        <p className="mb-4 text-xs text-[#556977]">
          Clusters returned by the backend duplicate-detection pipeline. Individual citizen
          grievances remain separately tracked and must be verified administratively.
        </p>

        {loading ? (
          <div className="h-28 animate-pulse rounded-xl bg-[#F1F5F6]" />
        ) : incidents.length === 0 ? (
          <div className="rounded-xl bg-[#F8FAFB] py-8 text-center text-xs text-[#647885]">
            No recurring incident clusters currently reported by the backend.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {incidents.map((inc) => (
              <article
                key={inc.root_incident_id}
                className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0E7478]">{inc.root_incident_id}</span>
                  <span className="rounded-full bg-[#EAF4F5] px-2 py-0.5 text-[10px] font-bold text-[#0E7478]">
                    {inc.status}
                  </span>
                </div>
                <p className="mt-1 font-bold text-[#0F354D]">{inc.title}</p>
                <p className="mt-0.5 text-[#556977]">Locality: {inc.locality || 'Unspecified'}</p>
                <p className="mt-1.5 text-[11px] text-[#334A59]">
                  Linked cases ({inc.linked_references.length}):{' '}
                  <span className="font-mono">{inc.linked_references.join(', ')}</span>
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </DepartmentLayout>
  );
}
