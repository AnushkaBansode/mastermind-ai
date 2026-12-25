import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { AuditEvent } from '../../types/grievance';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  FilterDropdown,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';

export function AdminAuditLogsPage() {
  const { t } = useLanguage();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [actorFilter, setActorFilter] = useState('');
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const rows = await grievanceService.listAuditLogs(
        { actor_type: actorFilter || undefined, limit: 100 },
        'SUPERVISOR'
      );
      setEvents(rows);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setIsAuthError(true);
        setError(err.detail);
      } else {
        setError(err instanceof Error ? err.message : t.ui.endpointUnavailable);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const onAuthChanged = () => void load();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (!q) return true;
      return (
        e.entity_id.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        e.reasoning_summary.toLowerCase().includes(q) ||
        (e.policy_rule ?? '').toLowerCase().includes(q) ||
        (e.agent_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [events, search]);

  const columns: DataTableColumn<AuditEvent>[] = [
    {
      key: 'time',
      header: 'Timestamp',
      sortValue: (r) => r.timestamp,
      render: (r) => (
        <span className="text-[11px] text-slate-600 dark:text-[#D8DCEB]/75">
          {new Date(r.timestamp).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actor',
      header: t.common.actor,
      sortValue: (r) => r.actor_type,
      render: (r) => (
        <div>
          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-violet-500/20 dark:text-violet-200">
            {r.actor_type}
          </span>
          <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-[#D8DCEB]/70">
            {r.agent_name || r.actor_id}
          </p>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action & Entity',
      sortValue: (r) => r.action,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#0B1026] dark:text-[#F5F3FF]">{r.action}</p>
          <p className="font-mono text-[11px] text-indigo-700 dark:text-violet-300">
            {r.entity_type}: {r.entity_id}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Structured Rationale & Rule',
      render: (r) => (
        <div className="max-w-md space-y-1 text-xs">
          <p className="text-slate-700 dark:text-[#D8DCEB]">{r.reasoning_summary}</p>
          {r.policy_rule && (
            <span className="inline-block rounded border border-indigo-200 px-1.5 py-0.5 font-mono text-[10px] text-indigo-700 dark:border-violet-400/25 dark:text-violet-300">
              {r.policy_rule}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'result',
      header: 'Outcome',
      sortValue: (r) => r.result,
      render: (r) => (
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
          {r.result}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.admin.name, to: '/admin/dashboard' },
          { label: t.portals.admin.nav.auditLogs },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.adminPortal.auditLogsTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.officer.auditTitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SearchInput value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
          <FilterDropdown
            label={t.common.actor}
            value={actorFilter}
            options={[
              { value: 'AI_SYSTEM', label: 'AI_SYSTEM' },
              { value: 'OFFICER', label: 'OFFICER' },
              { value: 'HUMAN_REVIEWER', label: 'HUMAN_REVIEWER' },
              { value: 'SUPERVISOR', label: 'SUPERVISOR' },
              { value: 'CITIZEN', label: 'CITIZEN' },
            ]}
            onChange={setActorFilter}
            allLabel="All Actors"
          />
        </div>
      </header>

      {error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void load()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'SUPERVISOR' } })
            )
          }
        />
      ) : (
        <DataTable data={filtered} columns={columns} rowKey={(r) => r.event_id} loading={loading} pageSize={15} />
      )}
    </div>
  );
}
