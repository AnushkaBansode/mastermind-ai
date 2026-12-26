import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, History, RefreshCw, Search } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type { AuditEvent } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';

export function AdminAuditLogsPage() {
  const preview = useDevPreview();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [query, setQuery] = useState('');
  const [actorFilter, setActorFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listAuditLogs()
        : await grievanceService.listAuditLogs(undefined, 'SUPERVISOR', 150);
      setEvents(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch audit log records.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (actorFilter !== 'all' && e.actor_type !== actorFilter) return false;
      if (!q) return true;
      return (
        e.action.toLowerCase().includes(q) ||
        e.entity_id.toLowerCase().includes(q) ||
        e.actor_id.toLowerCase().includes(q) ||
        e.reasoning_summary.toLowerCase().includes(q)
      );
    });
  }, [events, query, actorFilter]);

  return (
    <AdminLayout
      title="Audit & Accountability Reports"
      subtitle="Read-only chronological record of assignments, escalations, human reviews, and status changes."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'Audit & Reports' },
      ]}
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE2E6] bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search action, actor, complaint/incident ID, or reason..."
            aria-label="Search audit logs"
            className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] pl-9 pr-3 text-sm focus:border-[#0D9488] focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          aria-label="Filter by actor role"
          className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium"
        >
          <option value="all">All Roles</option>
          <option value="OFFICER">Officer</option>
          <option value="SUPERVISOR">Supervisor</option>
          <option value="HUMAN_REVIEWER">Human Reviewer</option>
          <option value="AI_SYSTEM">AI System</option>
          <option value="CITIZEN">Citizen</option>
        </select>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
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

      {loading ? (
        <div className="h-56 animate-pulse rounded-2xl bg-white" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <History className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#556977]">No audit records match your filter.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#DCE2E6] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor &amp; Role</th>
                  <th className="px-4 py-3">Entity ID</th>
                  <th className="px-4 py-3">Reason / Summary</th>
                  <th className="px-4 py-3">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F4]">
                {filtered.map((evt) => (
                  <tr key={evt.event_id} className="hover:bg-[#F8FAFB]">
                    <td className="whitespace-nowrap px-4 py-3 text-[#556977]">
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#0F354D]">
                      {evt.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="font-semibold text-[#0D9488]">{evt.actor_type}</span>
                      <span className="block font-mono text-[10px] text-[#647885]">{evt.actor_id}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#334A59]">
                      {evt.entity_id}
                    </td>
                    <td className="max-w-[280px] px-4 py-3 text-[#334A59]">
                      {evt.reasoning_summary || '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          evt.result === 'SUCCESS'
                            ? 'bg-teal-50 text-teal-800'
                            : evt.result === 'BLOCKED'
                              ? 'bg-red-50 text-red-800'
                              : 'bg-amber-50 text-amber-900'
                        }`}
                      >
                        {evt.result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
