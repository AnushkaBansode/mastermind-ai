import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Building2, CheckCircle2, FolderOpen, ShieldAlert } from 'lucide-react';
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
import type { DepartmentRecord, GrievanceCase } from '../../types/grievance';
import { RiskBadge, SensitiveLockBadge, StatusChip } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  ChartCard,
  DataTable,
  DonutBreakdownChart,
  ErrorState,
  HorizontalBarChart,
  KPIStatCard,
  LoadingSkeleton,
  type DataTableColumn,
} from '../../components/ui';

export function DepartmentDashboardPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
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
      const [deptRows, grievanceRows] = await Promise.all([
        grievanceService.listDepartments().catch(() => [] as DepartmentRecord[]),
        grievanceService.listGrievances({ limit: 100 }, role),
      ]);
      setDepartments(deptRows);
      setCases(grievanceRows);
      if (lockedDeptId) {
        setSelectedDeptId(lockedDeptId);
      }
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

  const scopedCases = useMemo(() => {
    const activeDept = lockedDeptId ?? selectedDeptId;
    if (!activeDept) return cases;
    return cases.filter((c) => c.department_id === activeDept);
  }, [cases, lockedDeptId, selectedDeptId]);

  const openCases = scopedCases.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status));
  const resolvedCases = scopedCases.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status));
  const atRiskCases = openCases.filter((c) => ['HIGH', 'CRITICAL'].includes(c.sla_prediction.risk_band));
  const humanReviewCases = scopedCases.filter((c) => c.status === 'HUMAN_REVIEW' || c.sensitive);

  const statusData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of scopedCases) {
      counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, value]) => ({ label, value }));
  }, [scopedCases]);

  const talukaData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of scopedCases) {
      const key = c.broad_location_taluka || 'Unspecified Taluka';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [scopedCases]);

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
      key: 'dept',
      header: 'Department',
      sortValue: (r) => r.department_name,
      render: (r) => <span className="text-xs font-medium">{r.department_name}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      sortValue: (r) => r.category_label,
      render: (r) => <span className="text-xs">{r.category_label}</span>,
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
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.department.name },
          { label: t.portals.department.nav.dashboard },
        ]}
      />

      <header className="relative overflow-hidden rounded-3xl border border-violet-400/30 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-lg">
        <img
          src={NANDED_ASSETS.stationPanorama.src}
          alt={NANDED_ASSETS.stationPanorama.alt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-30"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0B1026]/95 via-[#171B3D]/86 to-[#0B1026]/85"
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
              {t.portalHeroes.departmentHeading}
            </p>
            <h1 className="text-2xl font-bold text-[#F5F3FF]">
              {t.departmentPortal.dashboardTitle}
            </h1>
            <p className="text-sm text-[#D8DCEB]/85">
              {t.departmentPortal.dashboardSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="dept-scope-select" className="text-xs font-semibold text-[#D8DCEB]">
              {t.departmentPortal.scopeFilterLabel}:
            </label>
            <select
              id="dept-scope-select"
              value={lockedDeptId ?? selectedDeptId}
              disabled={Boolean(lockedDeptId)}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="rounded-xl border border-violet-400/35 bg-[#171B3D]/95 px-3 py-2 text-xs font-medium text-[#F5F3FF] disabled:opacity-70"
            >
              <option value="">{t.ui.allDepartments}</option>
              {departments.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.department_id} — {d.department_name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {loading ? (
        <LoadingSkeleton variant="cards" />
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
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPIStatCard
              label={t.departmentPortal.openCasesCol}
              value={openCases.length}
              tone="lavender"
              icon={<FolderOpen className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.departmentPortal.resolvedCasesCol}
              value={resolvedCases.length}
              tone="emerald"
              icon={<CheckCircle2 className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.officerPortal.kpiAtRisk}
              value={atRiskCases.length}
              tone="rose"
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.supervisor.kpiHumanReview}
              value={humanReviewCases.length}
              tone="amber"
              icon={<ShieldAlert className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard title={t.departmentPortal.statusBreakdown} badge={`${scopedCases.length} cases`}>
              <DonutBreakdownChart data={statusData} centerLabel={t.ui.items} />
            </ChartCard>
            <ChartCard
              title={t.departmentPortal.talukaBreakdown}
              subtitle="Nanded District"
              badge="Live DB"
            >
              <HorizontalBarChart data={talukaData} />
            </ChartCard>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              <Building2 className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
              <span>{t.officerPortal.assignedTitle}</span>
            </div>
            <DataTable
              data={scopedCases}
              columns={columns}
              rowKey={(r) => r.grievance_id}
              onRowClick={(r) =>
                navigate(`/officer/grievance-details/${encodeURIComponent(r.public_reference)}`)
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
