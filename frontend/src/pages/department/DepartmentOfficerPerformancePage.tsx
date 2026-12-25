import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  UnavailableBanner,
  type DataTableColumn,
} from '../../components/ui';

interface AssigneeWorkloadRow {
  assignee_id: string;
  total: number;
  open: number;
  resolved: number;
  criticalOrHigh: number;
}

export function DepartmentOfficerPerformancePage() {
  const { t } = useLanguage();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['SUPERVISOR', 'OFFICER']);
      const rows = await grievanceService.listGrievances({ limit: 100 }, role);
      setCases(rows);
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

  const rows: AssigneeWorkloadRow[] = useMemo(() => {
    const grouped = new Map<string, AssigneeWorkloadRow>();
    for (const c of cases) {
      const key = c.assignee_id || 'Unassigned';
      const current = grouped.get(key) ?? {
        assignee_id: key,
        total: 0,
        open: 0,
        resolved: 0,
        criticalOrHigh: 0,
      };
      current.total += 1;
      if (['RESOLVED', 'CLOSED'].includes(c.status)) {
        current.resolved += 1;
      } else {
        current.open += 1;
        if (['HIGH', 'CRITICAL'].includes(c.sla_prediction.risk_band)) {
          current.criticalOrHigh += 1;
        }
      }
      grouped.set(key, current);
    }
    return Array.from(grouped.values()).sort((a, b) => b.total - a.total);
  }, [cases]);

  const columns: DataTableColumn<AssigneeWorkloadRow>[] = [
    {
      key: 'assignee',
      header: t.departmentPortal.assigneeCol,
      sortValue: (r) => r.assignee_id,
      render: (r) => (
        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-violet-300">
          {r.assignee_id}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total Cases',
      sortValue: (r) => r.total,
      render: (r) => <span className="font-semibold">{r.total}</span>,
    },
    {
      key: 'open',
      header: t.departmentPortal.openCasesCol,
      sortValue: (r) => r.open,
      render: (r) => <span className="font-semibold text-sky-700 dark:text-sky-300">{r.open}</span>,
    },
    {
      key: 'resolved',
      header: t.departmentPortal.resolvedCasesCol,
      sortValue: (r) => r.resolved,
      render: (r) => <span className="font-semibold text-emerald-700 dark:text-emerald-300">{r.resolved}</span>,
    },
    {
      key: 'risk',
      header: t.departmentPortal.overdueCol,
      sortValue: (r) => r.criticalOrHigh,
      render: (r) => (
        <span className="font-semibold text-rose-700 dark:text-rose-300">{r.criticalOrHigh}</span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.department.name, to: '/department/dashboard' },
          { label: t.portals.department.nav.performance },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5">
        <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.departmentPortal.performanceTitle}
        </h1>
        <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
          {t.departmentPortal.performanceSubtitle}
        </p>
      </header>

      <UnavailableBanner
        title={t.departmentPortal.performanceTitle}
        detail={t.departmentPortal.rosterNotice}
      />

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
        <DataTable data={rows} columns={columns} rowKey={(r) => r.assignee_id} loading={loading} />
      )}
    </div>
  );
}
