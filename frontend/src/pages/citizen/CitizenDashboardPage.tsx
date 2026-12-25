import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  Lock,
  SearchCheck,
  ShieldAlert,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_ASSETS } from '../../constants/nandedMedia';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { RiskBadge, SensitiveLockBadge, StatusChip } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  KPIStatCard,
  LoadingSkeleton,
  NotificationCenter,
  UnavailableBanner,
  type DataTableColumn,
} from '../../components/ui';

export function CitizenDashboardPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lookupRef, setLookupRef] = useState('');

  const loadCases = async () => {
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
    void loadCases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleQuickLookup = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = lookupRef.trim();
    if (!trimmed) return;
    navigate(`/citizen/track-grievance/${encodeURIComponent(trimmed)}`);
  };

  const activeCount = cases.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status)).length;
  const resolvedCount = cases.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length;
  const sensitiveCount = cases.filter((c) => c.sensitive || c.identity_hiding).length;

  const columns: DataTableColumn<GrievanceCase>[] = [
    {
      key: 'ref',
      header: 'Reference',
      sortValue: (row) => row.public_reference,
      render: (row) => (
        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-violet-300">
          {row.public_reference}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category & Department',
      sortValue: (row) => row.category_label,
      render: (row) => (
        <div className="max-w-xs">
          <p className="truncate font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {row.category_label}
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
            {row.department_name}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (row) => row.status,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusChip status={row.status} />
          {row.sensitive && <SensitiveLockBadge />}
        </div>
      ),
    },
    {
      key: 'sla',
      header: 'SLA Risk',
      sortValue: (row) => row.sla_prediction.predicted_risk,
      render: (row) => <RiskBadge band={row.sla_prediction.risk_band} />,
    },
    {
      key: 'created',
      header: 'Filed',
      sortValue: (row) => row.created_at,
      render: (row) => (
        <span className="text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {new Date(row.created_at).toLocaleDateString()}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: t.portals.citizen.name }, { label: t.portals.citizen.nav.dashboard }]} />

      {/* Welcome Hero + Quick Lookup (Godavari Nanded Identity) */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-400/35 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-lg sm:p-8">
        <img
          src={NANDED_ASSETS.godavariTrikut.src}
          alt={NANDED_ASSETS.godavariTrikut.alt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#07131B]/95 via-[#0B1026]/85 to-[#171B3D]/80"
        />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                {t.auth.citizenSessionBadge}
              </span>
              <span className="inline-flex items-center rounded-full border border-amber-300/35 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200">
                {t.portalHeroes.districtBadge}
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#F5F3FF] sm:text-3xl">
              {t.portalHeroes.citizenHeading}
            </h1>
            <p className="text-sm text-[#D8DCEB]/90">
              {t.portalHeroes.citizenSubtext}
            </p>
          </div>

          <form onSubmit={handleQuickLookup} className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={lookupRef}
              onChange={(e) => setLookupRef(e.target.value)}
              placeholder={t.tracking.searchPlaceholder}
              aria-label={t.tracking.searchPlaceholder}
              className="flex-1 rounded-xl border border-emerald-300/35 bg-[#0B1026]/90 px-3.5 py-2.5 text-sm text-[#F5F3FF] placeholder:text-[#D8DCEB]/55 focus:border-emerald-300 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2.5 text-xs font-bold text-[#061318] hover:bg-emerald-300"
            >
              <SearchCheck className="h-4 w-4" />
              {t.tracking.searchButton}
            </button>
          </form>
        </div>

        <div className="relative z-10 mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Link
            to="/citizen/register-grievance"
            className="group flex items-start gap-3.5 rounded-2xl border border-white/15 bg-[#0B1026]/75 p-4 backdrop-blur-sm transition hover:border-emerald-300/60"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-[#061318]">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#F5F3FF] group-hover:text-emerald-300">
                {t.citizenPortal.quickRegisterTitle}
              </h2>
              <p className="mt-1 text-xs text-[#D8DCEB]/85">
                {t.citizenPortal.quickRegisterDesc}
              </p>
            </div>
          </Link>

          <Link
            to="/citizen/track-grievance"
            className="group flex items-start gap-3.5 rounded-2xl border border-white/15 bg-[#0B1026]/75 p-4 backdrop-blur-sm transition hover:border-violet-300/60"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/30 text-violet-200">
              <SearchCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#F5F3FF] group-hover:text-violet-300">
                {t.citizenPortal.quickTrackTitle}
              </h2>
              <p className="mt-1 text-xs text-[#D8DCEB]/85">
                {t.citizenPortal.quickTrackDesc}
              </p>
            </div>
          </Link>
        </div>
      </section>

      <div className="midnights-subcard flex items-start gap-2.5 rounded-2xl border border-emerald-400/30 px-4 py-3 text-xs text-slate-700 dark:text-[#D8DCEB]/85">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
        <span>{t.portalHeroes.citizenPrivacyNote}</span>
      </div>

      {/* KPI Row */}
      {loading ? (
        <LoadingSkeleton variant="cards" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadCases()} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KPIStatCard
            label={t.citizenPortal.kpiSubmitted}
            value={cases.length}
            tone="lavender"
            icon={<FileText className="h-4 w-4" />}
          />
          <KPIStatCard
            label={t.citizenPortal.kpiActive}
            value={activeCount}
            tone="sky"
            icon={<Clock className="h-4 w-4" />}
          />
          <KPIStatCard
            label={t.citizenPortal.kpiResolved}
            value={resolvedCount}
            tone="emerald"
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <KPIStatCard
            label={t.citizenPortal.kpiSensitive}
            value={sensitiveCount}
            tone="amber"
            icon={<ShieldAlert className="h-4 w-4" />}
          />
        </div>
      )}

      {/* Session Grievances + Portal Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.citizenPortal.recentGrievancesTitle}
            </h2>
            <Link
              to="/citizen/grievance-history"
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-violet-300"
            >
              {t.portals.citizen.nav.history} →
            </Link>
          </div>
          <DataTable
            data={cases}
            columns={columns}
            rowKey={(r) => r.grievance_id}
            loading={loading}
            pageSize={5}
            emptyTitle={t.common.noData}
            emptyDescription={t.citizenPortal.quickRegisterDesc}
            onRowClick={(row) => navigate(`/citizen/track-grievance/${encodeURIComponent(row.public_reference)}`)}
          />
        </div>

        <div className="space-y-4">
          <NotificationCenter authRole="CITIZEN" inline />
          <UnavailableBanner
            title={t.citizenPortal.feedbackTitle}
            detail={t.citizenPortal.feedbackUnavailable}
          />
        </div>
      </div>
    </div>
  );
}
