import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Info, Layers, Link2, MapPin } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type { IncidentClusterSummary } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';

export function AdminIncidentsPage() {
  const preview = useDevPreview();
  const [incidents, setIncidents] = useState<IncidentClusterSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Manual validated link tool (POST /api/incidents/link)
  const [primaryRef, setPrimaryRef] = useState('');
  const [duplicateRef, setDuplicateRef] = useState('');
  const [explanation, setExplanation] = useState('');
  const [linking, setLinking] = useState(false);
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linkErr, setLinkErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dash = preview.adapter
        ? await preview.adapter.getSupervisorDashboard()
        : await grievanceService.getSupervisorDashboard();
      setIncidents(dash.incidents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load civic incidents.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkErr(null);
    setLinkMsg(null);
    if (!primaryRef.trim() || !duplicateRef.trim() || explanation.trim().length < 5) {
      setLinkErr('Enter both complaint references and an explanation (at least 5 characters).');
      return;
    }
    setLinking(true);
    try {
      const payload = {
        primary_id_or_ref: primaryRef.trim(),
        duplicate_id_or_ref: duplicateRef.trim(),
        similarity_score: 0.85,
        explanation: explanation.trim(),
      };
      const result = preview.adapter
        ? await preview.adapter.linkIncident(payload)
        : await grievanceService.linkIncident(payload, 'SUPERVISOR');
      setLinkMsg(
        `Linked to incident ${result.incident_id} (${result.linked_references.length} separate complaint IDs preserved).`
      );
      setPrimaryRef('');
      setDuplicateRef('');
      setExplanation('');
      await loadData();
    } catch (err) {
      setLinkErr(err instanceof Error ? err.message : 'Unable to link complaints to incident.');
    } finally {
      setLinking(false);
    }
  };

  return (
    <AdminLayout
      title="Civic Incident Command Centre"
      subtitle="Coordinate multi-complaint civic problems without merging or deleting citizen grievances."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'Civic Incident Command Centre' },
      ]}
    >
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-4 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong>Accountability Rule:</strong> Grouping related complaints into an incident never
          merges, overwrites, or deletes individual grievances. Each citizen retains their own
          reference ID, department owner, status timeline, and verification step. Similarity alone
          does not prove two complaints share a single cause—authorised staff validate links.
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div key={k} className="h-32 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : incidents.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <Layers className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#556977]">
            No active incident groups returned by the backend.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {incidents.map((inc) => (
            <article
              key={inc.root_incident_id}
              className="rounded-2xl border border-[#DCE2E6] bg-white p-5 transition-colors hover:border-[#0D9488]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-extrabold text-[#0D9488]">
                  {inc.root_incident_id}
                </span>
                <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-bold text-teal-800">
                  {inc.status}
                </span>
              </div>
              <h2 className="mt-2 text-sm font-bold text-[#0F354D]">{inc.title}</h2>
              <p className="mt-1 flex items-center gap-1 text-xs text-[#556977]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" aria-hidden="true" />
                <span>{inc.locality || 'Unspecified locality'}</span>
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-[#EEF2F4] pt-3 text-[11px] text-[#556977]">
                <div>
                  <dt>Linked Complaints</dt>
                  <dd className="font-bold text-[#0F354D]">{inc.linked_references.length}</dd>
                </div>
                <div>
                  <dt>First / Latest Seen</dt>
                  <dd className="font-medium text-[#1A2B36]">
                    {new Date(inc.first_seen_at).toLocaleDateString()} –{' '}
                    {new Date(inc.last_seen_at).toLocaleDateString()}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] text-[#647885]">
                  {inc.linked_references.join(', ')}
                </span>
                <Link
                  to={`${preview.basePath}/admin/incidents/${encodeURIComponent(inc.root_incident_id)}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0F354D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B2A3E]"
                >
                  <span>Inspect</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Validate & Link Related Complaints (uses real POST /api/incidents/link) */}
      <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
        <div className="mb-3 flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#0F354D]">
            Link Related Complaints to an Incident
          </h2>
        </div>
        {linkErr ? (
          <div role="alert" className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            {linkErr}
          </div>
        ) : null}
        {linkMsg ? (
          <div role="status" className="mb-3 flex items-center gap-2 rounded-xl border border-teal-300 bg-teal-50 p-3 text-xs text-teal-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{linkMsg}</span>
          </div>
        ) : null}
        <form onSubmit={(e) => void handleLink(e)} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            type="text"
            value={primaryRef}
            onChange={(e) => setPrimaryRef(e.target.value)}
            placeholder="Primary Ref (e.g. DEMO-NND-001)"
            aria-label="Primary complaint reference"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] px-3 text-xs"
          />
          <input
            type="text"
            value={duplicateRef}
            onChange={(e) => setDuplicateRef(e.target.value)}
            placeholder="Related Ref (e.g. DEMO-NND-003)"
            aria-label="Related complaint reference"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] px-3 text-xs"
          />
          <input
            type="text"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Verified reason for linking..."
            aria-label="Link explanation"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] px-3 text-xs"
          />
          <button
            type="submit"
            disabled={linking}
            className="min-h-[40px] rounded-xl bg-[#0D9488] px-4 text-xs font-bold text-white hover:bg-[#0F766E] disabled:opacity-60"
          >
            {linking ? 'Linking...' : 'Link Complaints'}
          </button>
        </form>
      </section>
    </AdminLayout>
  );
}
