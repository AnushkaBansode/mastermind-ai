import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  getCachedStaffSession,
  getEffectiveStaffRole,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { DepartmentRecord, GrievanceCase } from '../../types/grievance';
import {
  Breadcrumbs,
  ChartCard,
  DonutBreakdownChart,
  ErrorState,
  HorizontalBarChart,
  LoadingSkeleton,
} from '../../components/ui';

export function DepartmentAnalyticsPage() {
  const { t } = useLanguage();
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [deptId, setDeptId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const officerSession = getCachedStaffSession('OFFICER');
  const supervisorSession = getCachedStaffSession('SUPERVISOR');
  const lockedDeptId = !supervisorSession && officerSession?.departmentId ? officerSession.departmentId : null;

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const role = getEffectiveStaffRole(['SUPERVISOR', 'OFFICER']);
      const [deptRows, rows] = await Promise.all([
        grievanceService.listDepartments().catch(() => [] as DepartmentRecord[]),
        grievanceService.listGrievances({ limit: 100 }, role),
      ]);
      setDepartments(deptRows);
      setCases(rows);
      if (lockedDeptId) setDeptId(lockedDeptId);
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

  const scoped = useMemo(() => {
    const active = lockedDeptId ?? deptId;
    return active ? cases.filter((c) => c.department_id === active) : cases;
  }, [cases, deptId, lockedDeptId]);

  const statusData = useMemo(() => {
    const map = new Map<string, number>();
    scoped.forEach((c) => map.set(c.status, (map.get(c.status) ?? 0) + 1));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [scoped]);

  const urgencyData = useMemo(() => {
    const map = new Map<string, number>();
    scoped.forEach((c) => map.set(c.urgency.toUpperCase(), (map.get(c.urgency.toUpperCase()) ?? 0) + 1));
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [scoped]);

  const talukaData = useMemo(() => {
    const map = new Map<string, number>();
    scoped.forEach((c) => {
      const k = c.broad_location_taluka || 'Unspecified';
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);
  }, [scoped]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    scoped.forEach((c) => {
      const k = c.category_label || 'Unresolved';
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [scoped]);

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.department.name, to: '/department/dashboard' },
          { label: t.portals.department.nav.analytics },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.departmentPortal.analyticsTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.departmentPortal.analyticsSubtitle}
          </p>
        </div>

        <select
          aria-label={t.departmentPortal.scopeFilterLabel}
          value={lockedDeptId ?? deptId}
          disabled={Boolean(lockedDeptId)}
          onChange={(e) => setDeptId(e.target.value)}
          className="rounded-xl border border-indigo-200 bg-white/95 px-3 py-2 text-xs font-medium text-[#0B1026] disabled:opacity-70 dark:border-violet-400/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
        >
          <option value="">{t.ui.allDepartments}</option>
          {departments.map((d) => (
            <option key={d.department_id} value={d.department_id}>
              {d.department_id} — {d.department_name}
            </option>
          ))}
        </select>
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
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'OFFICER' } })
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ChartCard title={t.departmentPortal.statusBreakdown} badge={`${scoped.length}`}>
            <DonutBreakdownChart data={statusData} centerLabel={t.ui.items} />
          </ChartCard>
          <ChartCard title={t.departmentPortal.urgencyBreakdown}>
            <HorizontalBarChart data={urgencyData} />
          </ChartCard>
          <ChartCard title={t.departmentPortal.talukaBreakdown}>
            <HorizontalBarChart data={talukaData} />
          </ChartCard>
          <ChartCard title={t.departmentPortal.categoryBreakdown}>
            <HorizontalBarChart data={categoryData} />
          </ChartCard>
        </div>
      )}
    </div>
  );
}
