import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { RiskBadge, SensitiveLockBadge, StatusChip } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  DataTable,
  DateRangeFilter,
  ErrorState,
  FilterDropdown,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';

export function OfficerAssignedPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['OFFICER', 'SUPERVISOR']);
      const rows = await grievanceService.listGrievances({ limit: 100 }, role);
      setCases(rows);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setIsAuthError(true);
        setError(err.status === 403 ? `${err.detail} — ${t.errors.departmentScopeNotice}` : err.detail);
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
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (urgencyFilter && c.urgency !== urgencyFilter) return false;
      if (fromDate && c.created_at.slice(0, 10) < fromDate) return false;
      if (toDate && c.created_at.slice(0, 10) > toDate) return false;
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
  }, [cases, fromDate, search, statusFilter, toDate, urgencyFilter]);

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
      key: 'summary',
      header: 'Grievance & Category',
      sortValue: (r) => r.category_label,
      render: (r) => (
        <div className="max-w-sm">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF] line-clamp-1">
            {r.category_label}
          </p>
          <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/80 line-clamp-1">
            {r.identity_hiding ? 'Identity-protected grievance' : r.description}
          </p>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Taluka / Locality',
      sortValue: (r) => r.broad_location_taluka,
      render: (r) => (
        <span className="text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {r.broad_location_taluka || '—'} · {r.broad_location_locality || '—'}
        </span>
      ),
    },
    {
      key: 'urgency',
      header: 'Urgency',
      sortValue: (r) => r.urgency,
      render: (r) => (
        <span className="rounded-full bg-indigo-100/80 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-800 dark:bg-violet-500/20 dark:text-violet-200">
          {r.urgency}
        </span>
      ),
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
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.officer.name, to: '/officer/dashboard' },
          { label: t.portals.officer.nav.assigned },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.officerPortal.assignedTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.officer.pageSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SearchInput value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            options={statusOptions}
            onChange={setStatusFilter}
            allLabel={t.ui.allStatuses}
          />
          <FilterDropdown
            label="Urgency"
            value={urgencyFilter}
            options={[
              { value: 'low', label: t.urgency.low },
              { value: 'medium', label: t.urgency.medium },
              { value: 'high', label: t.urgency.high },
            ]}
            onChange={setUrgencyFilter}
            allLabel={t.ui.allUrgencies}
          />
          <DateRangeFilter
            fromDate={fromDate}
            toDate={toDate}
            onFromChange={setFromDate}
            onToChange={setToDate}
          />
          {(search || statusFilter || urgencyFilter || fromDate || toDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('');
                setUrgencyFilter('');
                setFromDate('');
                setToDate('');
              }}
              className="rounded-xl border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-violet-400/30 dark:text-violet-300"
            >
              {t.ui.resetFilters}
            </button>
          )}
        </div>
      </header>

      {error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void load()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'OFFICER' } })
            )
          }
        />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(r) => r.grievance_id}
          loading={loading}
          onRowClick={(r) =>
            navigate(`/officer/grievance-details/${encodeURIComponent(r.public_reference)}`)
          }
        />
      )}
    </div>
  );
}
