import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Info, MapPin } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { buildLocalityIntelligence } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { HorizontalBarChart, SEMANTIC_COLORS } from '../../components/admin/AdminCharts';

export function AdminGeographicPage() {
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listGrievances()
        : await grievanceService.listGrievances('SUPERVISOR');
      setCases(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load geographic intelligence.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(cases.map((c) => (c.category_label || 'Uncategorized').split('—')[0].trim()))
      ).sort(),
    [cases]
  );

  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return cases;
    return cases.filter(
      (c) => (c.category_label || 'Uncategorized').split('—')[0].trim() === categoryFilter
    );
  }, [cases, categoryFilter]);

  const localities = useMemo(() => buildLocalityIntelligence(filtered), [filtered]);
  const hiddenCount = useMemo(() => filtered.filter((c) => c.identity_hiding).length, [filtered]);

  const bars = useMemo(
    () =>
      localities
        .filter((l) => l.locality !== 'Unspecified')
        .map((l) => ({
          label: `${l.locality} (${l.taluka})`,
          value: l.count,
          color: l.unresolved > 0 ? SEMANTIC_COLORS.inProgress : SEMANTIC_COLORS.resolved,
          sublabel: `(${l.unresolved} open · ${l.topCategory})`,
          href: `${preview.basePath}/department/grievances?q=${encodeURIComponent(l.locality)}`,
        })),
    [localities, preview.basePath]
  );

  return (
    <AdminLayout
      title="Geographic Grievance Intelligence"
      subtitle="Locality-level complaint concentration derived from verified non-masked location fields."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'Geographic Intelligence' },
      ]}
    >
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#CBD6DC] bg-white p-4 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F354D]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong>Map Coordinate Support Pending:</strong> The current backend schema (
          <code>GrievanceDetailOut</code>) stores <code>broad_location_taluka</code> and{' '}
          <code>broad_location_locality</code> without latitude/longitude coordinates. Rather than
          fabricating pins or heatmaps, this view aggregates verified locality text counts.
          {hiddenCount > 0 ? (
            <>
              {' '}
              <strong>{hiddenCount}</strong> identity-protected case
              {hiddenCount === 1 ? ' is' : 's are'} excluded for privacy.
            </>
          ) : null}
        </p>
      </div>

      <div className="flex justify-end">
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter localities by category"
          className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-semibold text-[#0F354D]"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      ) : (
        <div className="space-y-6">
          <HorizontalBarChart
            title="Locality Complaint Concentration"
            subtitle="Click any locality bar to inspect matching complaints."
            data={bars}
            emptyMessage="No non-masked locality records available for this category."
          />

          <section className="overflow-hidden rounded-2xl border border-[#DCE2E6] bg-white">
            <div className="border-b border-[#E7ECEE] px-5 py-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F354D]">Locality &amp; Taluka Summary</h2>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                  <tr>
                    <th className="px-5 py-3">Locality / Village</th>
                    <th className="px-5 py-3">Taluka</th>
                    <th className="px-5 py-3">Total Reports</th>
                    <th className="px-5 py-3">Open Backlog</th>
                    <th className="px-5 py-3">Top Category</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F4]">
                  {localities.map((l) => (
                    <tr key={`${l.taluka}-${l.locality}`} className="hover:bg-[#F8FAFB]">
                      <td className="px-5 py-3 font-semibold text-[#0F354D]">{l.locality}</td>
                      <td className="px-5 py-3 text-[#334A59]">{l.taluka}</td>
                      <td className="px-5 py-3 font-bold text-[#2563EB]">{l.count}</td>
                      <td className={`px-5 py-3 font-semibold ${l.unresolved > 0 ? 'text-amber-800' : 'text-teal-700'}`}>
                        {l.unresolved}
                      </td>
                      <td className="px-5 py-3 text-[#334A59]">{l.topCategory}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
