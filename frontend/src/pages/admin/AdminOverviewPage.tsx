import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertOctagon,
  ArrowRight,
  ClipboardList,
  Clock,
  Layers,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import {
  buildStatusDonutSlices,
  computeDepartmentMetrics,
} from '../../services/adminAnalytics';
import type { GrievanceCase, IncidentClusterSummary } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { StatusDonutChart } from '../../components/admin/AdminCharts';

export function AdminOverviewPage() {
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [incidents, setIncidents] = useState<IncidentClusterSummary[]>([]);
  const [escalationCount, setEscalationCount] = useState(0);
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
      setEscalationCount(dash?.escalations.filter((e) => !e.acknowledged).length ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load district command metrics.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const metrics = useMemo(() => computeDepartmentMetrics(cases), [cases]);
  const newlyReceived = useMemo(
    () => cases.filter((c) => Date.now() - Date.parse(c.created_at) <= 48 * 3_600_000).length,
    [cases]
  );
  const statusSlices = useMemo(
    () => buildStatusDonutSlices(cases, preview.basePath),
    [cases, preview.basePath]
  );

  return (
    <AdminLayout
      title="District Overview"
      subtitle="Nanded district grievance command centre — incidents, backlog, SLA health, and accountability."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#556977]">
          Access uses backend <code>SUPERVISOR</code> authorisation (no separate Collector role
          currently exists in backend auth).
        </p>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* 8 Compact Actionable District KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <DistrictKpi label="Total" value={metrics.total} loading={loading} to={`${preview.basePath}/admin/departments`} />
        <DistrictKpi label="New (48h)" value={newlyReceived} loading={loading} tone="text-blue-700" />
        <DistrictKpi label="Pending" value={metrics.pending} loading={loading} tone="text-amber-700" />
        <DistrictKpi label="In Progress" value={metrics.inProgress} loading={loading} tone="text-blue-700" />
        <DistrictKpi label="Resolved" value={metrics.resolved} loading={loading} tone="text-teal-700" />
        <DistrictKpi label="Overdue" value={metrics.overdue} loading={loading} tone="text-red-700" to={`${preview.basePath}/admin/escalations`} />
        <DistrictKpi
          label="SLA %"
          value={metrics.slaCompliancePct !== null ? `${metrics.slaCompliancePct}%` : '—'}
          loading={loading}
          tone="text-teal-700"
        />
        <DistrictKpi
          label="Escalations"
          value={escalationCount}
          loading={loading}
          tone="text-red-700"
          to={`${preview.basePath}/admin/escalations`}
        />
      </div>

      {/* Prominent USP: Civic Incident Command Centre Preview */}
      <section className="rounded-2xl border border-[#0D9488]/40 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#0D9488]" aria-hidden="true" />
              <h2 className="text-base font-extrabold text-[#0F354D]">
                Civic Incident Command Centre
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#556977]">
              Potentially related citizen complaints grouped into coordinated incidents while
              preserving every individual grievance ID, owner, and timeline.
            </p>
          </div>
          <Link
            to={`${preview.basePath}/admin/incidents`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 text-xs font-bold text-white hover:bg-[#0F766E]"
          >
            <span>Open Command Centre</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="h-28 animate-pulse rounded-xl bg-[#F1F5F6]" />
        ) : incidents.length === 0 ? (
          <p className="rounded-xl bg-[#F8FAFB] py-8 text-center text-xs text-[#647885]">
            No grouped civic incidents currently reported by the backend.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {incidents.slice(0, 4).map((inc) => (
              <Link
                key={inc.root_incident_id}
                to={`${preview.basePath}/admin/incidents/${encodeURIComponent(inc.root_incident_id)}`}
                className="group rounded-xl border border-[#DCE2E6] bg-[#F8FAFB] p-4 transition-colors hover:border-[#0D9488] hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-[#0D9488]">{inc.root_incident_id}</span>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                    {inc.linked_references.length} linked complaint
                    {inc.linked_references.length === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#0F354D] group-hover:text-[#0D9488]">
                  {inc.title}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs text-[#556977]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{inc.locality || 'Unspecified locality'}</span>
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Bottom grid: Status Donut + Command Shortcuts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl bg-white" />
          ) : (
            <StatusDonutChart
              title="District Status Distribution"
              subtitle="Unified semantic status counts summing to 100%."
              slices={statusSlices}
            />
          )}
        </div>
        <div className="space-y-3">
          {[
            { to: '/admin/departments', icon: ClipboardList, title: 'Department Performance', desc: 'Compare backlog, overdue count, and SLA compliance.' },
            { to: '/admin/geographic', icon: MapPin, title: 'Geographic Intelligence', desc: 'Inspect verified locality complaint concentration.' },
            { to: '/admin/escalations', icon: AlertOctagon, title: 'SLA & Escalations', desc: 'Separate predicted risk, nearing deadlines, and breaches.' },
            { to: '/admin/insights', icon: Clock, title: 'AI District Insights', desc: 'Data-grounded observations with supporting records.' },
          ].map(({ to, icon: Icon, title, desc }) => (
            <Link
              key={to}
              to={`${preview.basePath}${to}`}
              className="group flex items-start gap-3 rounded-2xl border border-[#DCE2E6] bg-white p-4 transition-colors hover:border-[#0D9488]"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F5] text-[#0D9488]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0F354D] group-hover:text-[#0D9488]">
                  {title}
                </p>
                <p className="mt-0.5 text-xs text-[#556977]">{desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}

function DistrictKpi({
  label,
  value,
  loading,
  tone = 'text-[#0F354D]',
  to,
}: {
  label: string;
  value: number | string;
  loading: boolean;
  tone?: string;
  to?: string;
}) {
  const inner = (
    <>
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#647885]">{label}</span>
      {loading ? (
        <div className="mt-2 h-6 w-8 animate-pulse rounded bg-[#E7ECEE]" />
      ) : (
        <p className={`mt-1 text-xl font-extrabold ${tone}`}>{value}</p>
      )}
    </>
  );
  if (to) {
    return (
      <Link
        to={to}
        className="block rounded-2xl border border-[#DCE2E6] bg-white p-3 transition-colors hover:border-[#0D9488]"
      >
        {inner}
      </Link>
    );
  }
  return <div className="rounded-2xl border border-[#DCE2E6] bg-white p-3">{inner}</div>;
}
