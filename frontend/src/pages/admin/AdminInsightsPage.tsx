import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Info, Lightbulb } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { buildLocalityIntelligence, isOverdue } from '../../services/adminAnalytics';
import type { GrievanceCase, IncidentClusterSummary } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';

interface GroundedInsight {
  id: string;
  observed: string;
  supportingData: string;
  period: string;
  whyItMatters: string;
  suggestedAction: string;
  limitation: string;
  href: string;
}

export function AdminInsightsPage() {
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
      setCases(rows);
      setIncidents(dash?.incidents ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate grounded insights.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const insights = useMemo<GroundedInsight[]>(() => {
    const out: GroundedInsight[] = [];
    const overdue = cases.filter(isOverdue);
    if (overdue.length > 0) {
      out.push({
        id: 'overdue',
        observed: `${overdue.length} active grievance${overdue.length === 1 ? ' has' : 's have'} breached their SLA deadline.`,
        supportingData: overdue.map((c) => c.public_reference).join(', '),
        period: 'All active returned records',
        whyItMatters: 'Delayed resolution reduces citizen trust and triggers escalation overhead.',
        suggestedAction: 'Review assignee progress in the SLA & Escalations centre.',
        limitation: 'Derived strictly from returned grievances; server-side historical trend endpoint pending.',
        href: `${preview.basePath}/admin/escalations`,
      });
    }

    const hotspots = buildLocalityIntelligence(cases).filter(
      (l) => l.count >= 2 && l.locality !== 'Unspecified'
    );
    if (hotspots[0]) {
      const h = hotspots[0];
      out.push({
        id: `hotspot-${h.locality}`,
        observed: `Repeated complaints concentrated in ${h.locality} (${h.taluka}).`,
        supportingData: `${h.count} non-masked reports (${h.unresolved} still open), led by ${h.topCategory}.`,
        period: 'All active returned records',
        whyItMatters: 'Recurring locality complaints often indicate a shared root infrastructure issue.',
        suggestedAction: 'Inspect linked incidents and coordinate a single site inspection.',
        limitation: 'Excludes identity-protected records; exact lat/lng clustering is not yet supported.',
        href: `${preview.basePath}/admin/geographic`,
      });
    }

    if (incidents.length > 0) {
      out.push({
        id: 'incidents',
        observed: `${incidents.length} multi-complaint civic incident cluster${incidents.length === 1 ? ' is' : 's are'} active.`,
        supportingData: incidents.map((i) => `${i.root_incident_id} (${i.linked_references.length} cases)`).join(', '),
        period: 'Active backend incidents',
        whyItMatters: 'Coordinated department action prevents duplicate field visits while keeping citizen records separate.',
        suggestedAction: 'Validate linked complaint references inside the Civic Incident Command Centre.',
        limitation: 'Similarity hints require authorised human validation.',
        href: `${preview.basePath}/admin/incidents`,
      });
    }

    return out;
  }, [cases, incidents, preview.basePath]);

  return (
    <AdminLayout
      title="AI District Insights"
      subtitle="Advisory, explainable observations grounded strictly in returned district records."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'AI District Insights' },
      ]}
    >
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-4 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p>
          Every insight below cites supporting complaint or incident references. No trends,
          projections, or recommendations are invented when data is insufficient.
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((k) => (
            <div key={k} className="h-40 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : insights.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <Lightbulb className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#556977]">
            Insufficient data to generate reliable district-level insights yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {insights.map((ins) => (
            <article key={ins.id} className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
              <div className="mb-2 flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">{ins.observed}</h2>
              </div>
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-[#F8FAFB] p-3">
                  <dt className="font-semibold text-[#647885]">Supporting Data</dt>
                  <dd className="mt-1 font-mono text-[11px] text-[#0F354D]">{ins.supportingData}</dd>
                </div>
                <div className="rounded-xl bg-[#F8FAFB] p-3">
                  <dt className="font-semibold text-[#647885]">Why It Matters</dt>
                  <dd className="mt-1 text-[#334A59]">{ins.whyItMatters}</dd>
                </div>
                <div className="rounded-xl bg-[#F8FAFB] p-3">
                  <dt className="font-semibold text-[#647885]">Suggested Administrative Action</dt>
                  <dd className="mt-1 text-[#334A59]">{ins.suggestedAction}</dd>
                </div>
                <div className="rounded-xl bg-[#F8FAFB] p-3">
                  <dt className="font-semibold text-[#647885]">Period &amp; Limitation</dt>
                  <dd className="mt-1 text-[#556977]">
                    {ins.period} · {ins.limitation}
                  </dd>
                </div>
              </dl>
              <Link
                to={ins.href}
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#0D9488] hover:underline"
              >
                <span>Open supporting view</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
