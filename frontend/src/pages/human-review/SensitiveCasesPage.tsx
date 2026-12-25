import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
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
  ErrorState,
  FilterDropdown,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';

export function SensitiveCasesPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['HUMAN_REVIEWER', 'SUPERVISOR']);
      const rows = await grievanceService.listGrievances({ limit: 100 }, role);
      setCases(
        rows.filter(
          (c) => c.sensitive || c.identity_hiding || c.policy.auto_close_blocked || c.status === 'HUMAN_REVIEW'
        )
      );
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
        c.original_text.toLowerCase().includes(q)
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
      key: 'category',
      header: 'Protected Category & Text',
      sortValue: (r) => r.category_label,
      render: (r) => (
        <div className="max-w-sm">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{r.category_label}</p>
          <p className="text-xs text-slate-600 dark:text-[#D8DCEB]/80 line-clamp-1">
            {r.original_text}
          </p>
        </div>
      ),
    },
    {
      key: 'safeguards',
      header: 'Safeguards',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <SensitiveLockBadge label={r.identity_hiding ? 'Identity Hiding' : 'Sensitive'} />
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (r) => r.status,
      render: (r) => <StatusChip status={r.status} />,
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
          { label: t.portals.humanReview.name, to: '/human-review/dashboard' },
          { label: t.portals.humanReview.nav.sensitive },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.humanReviewPortal.sensitiveCasesTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.humanReviewPortal.sensitiveCasesSubtitle}
          </p>
        </div>

        <div className="midnights-subcard flex items-center gap-2 rounded-xl border border-indigo-200/80 px-3.5 py-2 text-xs text-indigo-900 dark:border-violet-400/25 dark:text-violet-200">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{t.humanReviewPortal.unmaskedBanner}</span>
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
        </div>
      </header>

      {error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void load()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'HUMAN_REVIEWER' } })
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
