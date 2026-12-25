import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  Clock,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_ASSETS } from '../../constants/nandedMedia';
import {
  ApiError,
  getCachedStaffSession,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase, HistoricalGrievanceRecord } from '../../types/grievance';
import {
  RiskBadge,
  SensitiveLockBadge,
  SlaStateBadge,
  StatusChip,
} from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  KPIStatCard,
  LoadingSkeleton,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';

type QuickFilter = 'ALL' | 'HIGH_RISK' | 'AWAITING_CITIZEN' | 'HUMAN_REVIEW';

export function OfficerOverviewPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [history, setHistory] = useState<HistoricalGrievanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [search, setSearch] = useState('');

  const officerSession = getCachedStaffSession('OFFICER');

  const loadQueue = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['OFFICER', 'SUPERVISOR']);
      const [rows, histRows] = await Promise.all([
        grievanceService.listGrievances({}, role),
        grievanceService.listHistoricalGrievances(10, 0, role).catch(() => [] as HistoricalGrievanceRecord[]),
      ]);
      setCases(rows);
      setHistory(histRows);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setIsAuthError(true);
        setError(
          err.status === 403 ? `${err.detail} — ${t.errors.departmentScopeNotice}` : err.detail
        );
      } else {
        setError(err instanceof Error ? err.message : t.ui.endpointUnavailable);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
    const onAuthChanged = () => void loadQueue();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inProgressCount = cases.filter((c) => c.status === 'IN_PROGRESS' || c.status === 'ASSIGNED').length;
  const highRiskCount = cases.filter((c) =>
    ['HIGH', 'CRITICAL'].includes(c.sla_prediction.risk_band)
  ).length;
  const waitingCount = cases.filter((c) => c.status === 'WAITING_FOR_CITIZEN').length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (quickFilter === 'HIGH_RISK' && !['HIGH', 'CRITICAL'].includes(c.sla_prediction.risk_band)) {
        return false;
      }
      if (quickFilter === 'AWAITING_CITIZEN' && c.status !== 'WAITING_FOR_CITIZEN') return false;
      if (quickFilter === 'HUMAN_REVIEW' && c.status !== 'HUMAN_REVIEW') return false;
      if (!q) return true;
      return (
        c.public_reference.toLowerCase().includes(q) ||
        c.category_label.toLowerCase().includes(q) ||
        c.department_name.toLowerCase().includes(q) ||
        c.broad_location_locality.toLowerCase().includes(q) ||
        c.broad_location_taluka.toLowerCase().includes(q)
      );
    });
  }, [cases, quickFilter, search]);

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
      header: 'Category & Location',
      sortValue: (r) => r.category_label,
      render: (r) => (
        <div className="max-w-xs">
          <p className="truncate font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {r.category_label}
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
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
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <SlaStateBadge
            remainingHours={r.sla_prediction.remaining_hours}
            riskBand={r.sla_prediction.risk_band}
          />
          <RiskBadge band={r.sla_prediction.risk_band} />
        </div>
      ),
    },
    {
      key: 'due',
      header: 'Remaining',
      sortValue: (r) => r.sla_prediction.remaining_hours ?? 99999,
      render: (r) => {
        const hrs = r.sla_prediction.remaining_hours;
        if (hrs === null) return <span className="text-xs text-slate-500">—</span>;
        if (hrs < 0) {
          return (
            <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
              {Math.abs(hrs).toFixed(1)}h overdue
            </span>
          );
        }
        return (
          <span className="text-xs font-medium text-slate-700 dark:text-[#D8DCEB]">
            {hrs.toFixed(1)}h left
          </span>
        );
      },
    },
  ];

  const overdueCount = cases.filter(
    (c) => c.sla_prediction.remaining_hours !== null && c.sla_prediction.remaining_hours < 0
  ).length;

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[{ label: t.portals.officer.name }, { label: t.portals.officer.nav.dashboard }]}
      />

      <header className="relative overflow-hidden rounded-3xl border border-indigo-400/30 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-lg">
        <img
          src={NANDED_ASSETS.tarodaNaka.src}
          alt={NANDED_ASSETS.tarodaNaka.alt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#090F24]/95 via-[#0B1026]/86 to-[#171B3D]/85"
        />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-300">
              {t.portalHeroes.officerHeading}
            </p>
            <h1 className="text-2xl font-bold text-[#F5F3FF]">
              {t.officer.pageTitle}
            </h1>
            <p className="text-sm text-[#D8DCEB]/85">
              {t.officerPortal.dashboardSubtitle}
            </p>
            {officerSession?.departmentId && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-indigo-300/40 bg-indigo-500/20 px-3 py-1 text-xs font-semibold text-indigo-200">
                Authorized Department Scope: {officerSession.departmentId}
              </p>
            )}
          </div>
          <Link
            to="/officer/assigned-grievances"
            className="rounded-xl bg-indigo-400 px-4 py-2 text-xs font-bold text-[#0B1026] hover:bg-indigo-300"
          >
            {t.portals.officer.nav.assigned} →
          </Link>
        </div>
      </header>

      {overdueCount > 0 && !loading && !error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-rose-400/70 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900 dark:border-rose-500/45 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            {overdueCount} grievance(s) in your active queue have exceeded their SLA deadline and require priority action.
          </span>
        </div>
      )}

      {loading ? (
        <LoadingSkeleton variant="cards" />
      ) : error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void loadQueue()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'OFFICER' } })
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPIStatCard
              label={t.officerPortal.kpiTotal}
              value={cases.length}
              tone="lavender"
              icon={<Briefcase className="h-4 w-4" />}
              active={quickFilter === 'ALL'}
              onClick={() => setQuickFilter('ALL')}
            />
            <KPIStatCard
              label={t.officerPortal.kpiInProgress}
              value={inProgressCount}
              tone="sky"
              icon={<Clock className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.officerPortal.kpiAtRisk}
              value={highRiskCount}
              tone="rose"
              icon={<AlertTriangle className="h-4 w-4" />}
              active={quickFilter === 'HIGH_RISK'}
              onClick={() => setQuickFilter('HIGH_RISK')}
            />
            <KPIStatCard
              label={t.officerPortal.kpiClarification}
              value={waitingCount}
              tone="amber"
              icon={<HelpCircle className="h-4 w-4" />}
              active={quickFilter === 'AWAITING_CITIZEN'}
              onClick={() => setQuickFilter('AWAITING_CITIZEN')}
            />
          </div>

          <div className="midnights-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <SearchInput value={search} onChange={setSearch} className="min-w-[240px] flex-1" />
            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'HIGH_RISK', 'AWAITING_CITIZEN', 'HUMAN_REVIEW'] as QuickFilter[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQuickFilter(key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      quickFilter === key
                        ? 'bg-indigo-600 text-white dark:bg-violet-500 dark:text-[#0B1026]'
                        : 'border border-indigo-200 bg-white text-slate-700 hover:bg-indigo-50 dark:border-violet-400/25 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]'
                    }`}
                  >
                    {key === 'ALL'
                      ? t.officer.filterAll
                      : key === 'HIGH_RISK'
                        ? t.officer.filterHighRisk
                        : key === 'AWAITING_CITIZEN'
                          ? t.officerPortal.kpiClarification
                          : t.reviewer.pageTitle}
                  </button>
                )
              )}
            </div>
          </div>

          {cases.some((c) => c.sensitive) && (
            <div className="midnights-subcard flex items-center gap-2.5 rounded-2xl border border-amber-300/65 px-4 py-3 text-xs text-amber-900 dark:border-amber-400/30 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{t.officerPortal.sensitiveBlockedNotice}</span>
            </div>
          )}

          <DataTable
            data={filtered}
            columns={columns}
            rowKey={(r) => r.grievance_id}
            pageSize={10}
            initialSortKey="due"
            initialSortDir="asc"
            onRowClick={(r) =>
              navigate(`/officer/grievance-details/${encodeURIComponent(r.public_reference)}`)
            }
          />

          {cases[0] && (
            <section className="midnights-card rounded-2xl p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500 dark:text-[#D8DCEB]/70">Latest Active Case:</span>
                  <Link
                    to={`/officer/grievance-details/${encodeURIComponent(cases[0].public_reference)}`}
                    className="font-mono font-bold text-indigo-700 hover:underline dark:text-violet-300"
                  >
                    {cases[0].public_reference}
                  </Link>
                  <StatusChip status={cases[0].status} />
                </div>
                <span className="text-slate-600 dark:text-[#D8DCEB]/80">{cases[0].category_label}</span>
              </div>
            </section>
          )}

          {history.length > 0 && (
            <section className="midnights-card rounded-2xl p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                {t.adminPortal.historicalArchiveTitle}
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {history.slice(0, 6).map((h) => (
                  <div key={h.grievance_id} className="midnights-subcard rounded-xl p-2.5">
                    <span className="font-mono font-bold text-indigo-700 dark:text-violet-300">
                      {h.grievance_id}
                    </span>
                    <p className="mt-0.5 truncate text-slate-600 dark:text-[#D8DCEB]/80">
                      {h.category} · {h.broad_location_taluka}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
