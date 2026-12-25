import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase, HistoricalGrievanceRecord } from '../../types/grievance';
import {
  Breadcrumbs,
  ChartCard,
  DataTable,
  DonutBreakdownChart,
  ErrorState,
  HorizontalBarChart,
  LoadingSkeleton,
  UnavailableBanner,
  type DataTableColumn,
} from '../../components/ui';

export function AdminAnalyticsPage() {
  const { t } = useLanguage();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [history, setHistory] = useState<HistoricalGrievanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const [liveCases, histRows] = await Promise.all([
        grievanceService.listGrievances({ limit: 100 }, 'SUPERVISOR'),
        grievanceService.listHistoricalGrievances({ limit: 50, offset: 0 }, 'SUPERVISOR').catch(
          () => [] as HistoricalGrievanceRecord[]
        ),
      ]);
      setCases(liveCases);
      setHistory(histRows);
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

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    cases.forEach((c) => map.set(c.status, (map.get(c.status) ?? 0) + 1));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [cases]);

  const riskData = useMemo(() => {
    const map = new Map<string, number>();
    cases.forEach((c) =>
      map.set(c.sla_prediction.risk_band, (map.get(c.sla_prediction.risk_band) ?? 0) + 1)
    );
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [cases]);

  const talukaData = useMemo(() => {
    const map = new Map<string, number>();
    cases.forEach((c) => {
      const key = c.broad_location_taluka || 'Unspecified';
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [cases]);

  const deptData = useMemo(() => {
    const map = new Map<string, number>();
    cases.forEach((c) => {
      const key = c.department_name || c.department_id || 'Unassigned';
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [cases]);

  const historyCols: DataTableColumn<HistoricalGrievanceRecord>[] = [
    {
      key: 'id',
      header: 'Historical ID',
      sortValue: (r) => r.grievance_id,
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-violet-300">
          {r.grievance_id}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      sortValue: (r) => r.category,
      render: (r) => <span className="text-xs font-medium">{r.category}</span>,
    },
    {
      key: 'taluka',
      header: 'Taluka / Locality',
      sortValue: (r) => r.broad_location_taluka,
      render: (r) => (
        <span className="text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {r.broad_location_taluka} · {r.broad_location_locality}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Outcome Status',
      sortValue: (r) => r.status,
      render: (r) => <span className="text-xs font-semibold">{r.status}</span>,
    },
    {
      key: 'origin',
      header: 'Origin',
      render: (r) => (
        <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
          {r.data_origin || 'synthetic'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.admin.name, to: '/admin/dashboard' },
          { label: t.portals.admin.nav.analytics },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5">
        <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.adminPortal.analyticsTitle}
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {t.departmentPortal.analyticsSubtitle}
        </p>
      </header>

      {loading ? (
        <LoadingSkeleton variant="detail" />
      ) : error ? (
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
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard title={t.departmentPortal.statusBreakdown} badge={`${cases.length}`}>
              <DonutBreakdownChart data={statusData} centerLabel="Live" />
            </ChartCard>
            <ChartCard title="SLA Risk Distribution">
              <DonutBreakdownChart data={riskData} centerLabel="SLA" />
            </ChartCard>
            <ChartCard title={t.adminPortal.districtMapTitle}>
              <HorizontalBarChart data={talukaData} />
            </ChartCard>
            <ChartCard title={t.adminPortal.departmentCompareTitle}>
              <HorizontalBarChart data={deptData} />
            </ChartCard>
          </div>

          <section className="space-y-3">
            <UnavailableBanner
              title={t.adminPortal.historicalArchiveTitle}
              detail={t.adminPortal.historicalArchiveNote}
            />
            <DataTable
              data={history}
              columns={historyCols}
              rowKey={(r) => r.grievance_id}
              pageSize={10}
            />
          </section>
        </>
      )}
    </div>
  );
}
