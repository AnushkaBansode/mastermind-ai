import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { RiskBadge, SensitiveLockBadge, StatusChip } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  FilterDropdown,
  SearchInput,
  UnavailableBanner,
  type DataTableColumn,
} from '../../components/ui';

export function CitizenHistoryPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await grievanceService.listCitizenScopedGrievances();
      setCases(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ui.endpointUnavailable);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.public_reference.toLowerCase().includes(q) ||
        c.category_label.toLowerCase().includes(q) ||
        c.department_name.toLowerCase().includes(q) ||
        c.broad_location_locality.toLowerCase().includes(q) ||
        c.broad_location_taluka.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      );
    });
  }, [cases, search, statusFilter]);

  const statusOptions = Array.from(new Set(cases.map((c) => c.status))).map((s) => ({
    value: s,
    label: s,
  }));

  const columns: DataTableColumn<GrievanceCase>[] = [
    {
      key: 'ref',
      header: 'Reference',
      sortValue: (r) => r.public_reference,
      render: (r) => (
        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-violet-300">
          {r.public_reference}
        </span>
      ),
    },
    {
      key: 'desc',
      header: 'Grievance & Locality',
      render: (r) => (
        <div className="max-w-sm">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF] line-clamp-1">
            {r.category_label}
          </p>
          <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/80 line-clamp-1">
            {r.identity_hiding ? 'Identity-protected submission' : r.description}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/65">
            {r.broad_location_locality || '—'} · {r.broad_location_taluka || 'Nanded'}
          </p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Department',
      sortValue: (r) => r.department_name,
      render: (r) => <span className="text-xs text-slate-700 dark:text-[#D8DCEB]">{r.department_name}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusChip status={r.status} />
          {r.sensitive && <SensitiveLockBadge />}
        </div>
      ),
    },
    {
      key: 'sla',
      header: 'SLA Risk',
      sortValue: (r) => r.sla_prediction.predicted_risk,
      render: (r) => <RiskBadge band={r.sla_prediction.risk_band} />,
    },
    {
      key: 'date',
      header: 'Submitted',
      sortValue: (r) => r.created_at,
      render: (r) => (
        <span className="text-xs text-slate-600 dark:text-[#D8DCEB]/75">
          {new Date(r.created_at).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.citizen.name, to: '/citizen/dashboard' },
          { label: t.portals.citizen.nav.history },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5">
        <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.citizenPortal.historyTitle}
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {t.citizenPortal.historySubtitle}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <SearchInput value={search} onChange={setSearch} className="min-w-[240px] flex-1" />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            options={statusOptions}
            onChange={setStatusFilter}
            allLabel={t.ui.allStatuses}
          />
          {(search || statusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
              }}
              className="rounded-xl border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-violet-400/30 dark:text-violet-300 dark:hover:bg-violet-500/15"
            >
              {t.ui.resetFilters}
            </button>
          )}
        </div>
      </header>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(r) => r.grievance_id}
          loading={loading}
          emptyTitle={t.ui.noMatches}
          emptyDescription={t.citizenPortal.quickRegisterDesc}
          onRowClick={(r) => navigate(`/citizen/track-grievance/${encodeURIComponent(r.public_reference)}`)}
        />
      )}

      <UnavailableBanner
        title={t.citizenPortal.feedbackTitle}
        detail={t.citizenPortal.feedbackUnavailable}
      />
    </div>
  );
}
