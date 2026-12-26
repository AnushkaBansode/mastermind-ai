import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, History, Search } from 'lucide-react';
import { grievanceService } from '../../services/grievanceService';
import { useDevPreview } from '../../dev/DevPreviewContext';
import type { GrievanceCase, HistoricalGrievanceRecord } from '../../types/grievance';
import { OfficerLayout } from '../../components/officer/OfficerLayout';
import { AdminGrievanceTable } from '../../components/admin/AdminGrievanceTable';

export function OfficerHistoryPage() {
  const preview = useDevPreview();
  const [resolved, setResolved] = useState<GrievanceCase[]>([]);
  const [historical, setHistorical] = useState<HistoricalGrievanceRecord[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [liveRows, histRows] = preview.adapter
        ? await Promise.all([
            preview.adapter.listGrievances(),
            preview.adapter.listHistoricalGrievances(),
          ])
        : await Promise.all([
            grievanceService.listGrievances('OFFICER'),
            grievanceService.listHistoricalGrievances(30, 0).catch(() => [] as HistoricalGrievanceRecord[]),
          ]);
      setResolved(liveRows.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED'));
      setHistorical(histRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load case history.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredHistorical = historical.filter((h) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      h.grievance_id.toLowerCase().includes(q) ||
      h.category.toLowerCase().includes(q) ||
      h.broad_location_locality.toLowerCase().includes(q) ||
      h.complaint_text.toLowerCase().includes(q)
    );
  });

  return (
    <OfficerLayout
      title="Case History & Precedents"
      subtitle="Resolved live grievances and authorized historical grievance archive."
    >
      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#0F354D]">
          Resolved / Closed Live Cases ({resolved.length})
        </h2>
        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-white" />
        ) : (
          <AdminGrievanceTable
            items={resolved}
            getDetailHref={(c) => `${preview.basePath}/officer/grievances/${encodeURIComponent(c.public_reference)}`}
            emptyMessage="No resolved or closed cases recorded yet."
          />
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#0F354D]">
              Historical Reference Archive ({filteredHistorical.length})
            </h2>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter archive..."
              aria-label="Filter historical archive"
              className="min-h-[38px] w-full rounded-xl border border-[#CBD6DC] bg-white pl-9 pr-3 text-xs focus:border-[#0E7478] focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-white" />
        ) : filteredHistorical.length === 0 ? (
          <div className="rounded-2xl border border-[#DDE3E6] bg-white p-8 text-center text-xs text-[#647885]">
            No historical archive records returned by the backend.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredHistorical.slice(0, 12).map((h) => (
              <article
                key={h.grievance_id}
                className="rounded-2xl border border-[#DDE3E6] bg-white p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0E7478]">{h.grievance_id}</span>
                  <span className="rounded-full bg-[#F1F5F6] px-2 py-0.5 text-[10px] font-semibold text-[#334A59]">
                    {h.status}
                  </span>
                </div>
                <p className="mt-1 font-semibold text-[#0F354D]">
                  {h.category} — {h.subcategory}
                </p>
                <p className="mt-1 line-clamp-2 text-[#556977]">{h.complaint_text}</p>
                <p className="mt-2 text-[11px] text-[#647885]">
                  {h.broad_location_locality || h.broad_location_taluka || 'Nanded'} · {h.submission_date}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </OfficerLayout>
  );
}
