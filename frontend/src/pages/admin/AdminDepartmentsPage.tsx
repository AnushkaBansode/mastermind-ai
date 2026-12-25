import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { CategoryMasterRecord, DepartmentRecord, DepartmentWorkloadStat } from '../../types/grievance';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  KPIStatCard,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';
import { Building2, FolderKanban, ShieldAlert, AlertTriangle } from 'lucide-react';

interface DepartmentMatrixRow {
  department_id: string;
  department_name: string;
  service_scope: string;
  jurisdiction_type: string;
  contact_channel: string;
  category_count: number;
  open_cases: number;
  at_risk_cases: number;
  overdue_cases: number;
  human_review_cases: number;
}

export function AdminDepartmentsPage() {
  const { t } = useLanguage();
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [categories, setCategories] = useState<CategoryMasterRecord[]>([]);
  const [workloads, setWorkloads] = useState<DepartmentWorkloadStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const [deptRows, catRows, dash] = await Promise.all([
        grievanceService.listDepartments(),
        grievanceService.listCategories(),
        grievanceService.getSupervisorDashboard(),
      ]);
      setDepartments(deptRows);
      setCategories(catRows);
      setWorkloads(dash.workloads);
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

  const matrix: DepartmentMatrixRow[] = useMemo(() => {
    const workloadMap = new Map(workloads.map((w) => [w.department_id, w]));
    const catCountMap = new Map<string, number>();
    for (const c of categories) {
      catCountMap.set(
        c.responsible_department_id,
        (catCountMap.get(c.responsible_department_id) ?? 0) + 1
      );
    }
    const q = search.trim().toLowerCase();
    return departments
      .map((d) => {
        const w = workloadMap.get(d.department_id);
        return {
          department_id: d.department_id,
          department_name: d.department_name,
          service_scope: d.service_scope,
          jurisdiction_type: d.jurisdiction_type,
          contact_channel: d.contact_channel,
          category_count: catCountMap.get(d.department_id) ?? 0,
          open_cases: w?.open_cases ?? 0,
          at_risk_cases: w?.at_risk_cases ?? 0,
          overdue_cases: w?.overdue_cases ?? 0,
          human_review_cases: w?.human_review_cases ?? 0,
        };
      })
      .filter(
        (r) =>
          !q ||
          r.department_id.toLowerCase().includes(q) ||
          r.department_name.toLowerCase().includes(q) ||
          r.service_scope.toLowerCase().includes(q) ||
          r.jurisdiction_type.toLowerCase().includes(q)
      );
  }, [categories, departments, search, workloads]);

  const columns: DataTableColumn<DepartmentMatrixRow>[] = [
    {
      key: 'id',
      header: 'Dept ID',
      sortValue: (r) => r.department_id,
      render: (r) => (
        <span className="font-mono text-xs font-bold text-indigo-700 dark:text-violet-300">
          {r.department_id}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Department & Service Scope',
      sortValue: (r) => r.department_name,
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{r.department_name}</p>
          <p className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/70 line-clamp-1">
            {r.service_scope}
          </p>
        </div>
      ),
    },
    {
      key: 'jurisdiction',
      header: 'Jurisdiction',
      sortValue: (r) => r.jurisdiction_type,
      render: (r) => <span className="text-xs">{r.jurisdiction_type}</span>,
    },
    {
      key: 'cats',
      header: 'Categories',
      sortValue: (r) => r.category_count,
      render: (r) => <span className="font-semibold">{r.category_count}</span>,
    },
    {
      key: 'open',
      header: 'Open',
      sortValue: (r) => r.open_cases,
      render: (r) => <span className="font-semibold text-sky-700 dark:text-sky-300">{r.open_cases}</span>,
    },
    {
      key: 'risk',
      header: 'At Risk / Overdue',
      sortValue: (r) => r.at_risk_cases + r.overdue_cases,
      render: (r) => (
        <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
          {r.at_risk_cases} / {r.overdue_cases}
        </span>
      ),
    },
    {
      key: 'review',
      header: 'Human Review',
      sortValue: (r) => r.human_review_cases,
      render: (r) => <span className="font-semibold text-amber-700 dark:text-amber-300">{r.human_review_cases}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.admin.name, to: '/admin/dashboard' },
          { label: t.portals.admin.nav.departments },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.adminPortal.departmentsTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.adminPortal.departmentCompareTitle}
          </p>
        </div>

        <SearchInput value={search} onChange={setSearch} />
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KPIStatCard
          label="Official Departments"
          value={departments.length}
          tone="lavender"
          icon={<Building2 className="h-4 w-4" />}
        />
        <KPIStatCard
          label="Category Master Rules"
          value={categories.length}
          tone="sky"
          icon={<FolderKanban className="h-4 w-4" />}
        />
        <KPIStatCard
          label="Open Backlog"
          value={workloads.reduce((s, w) => s + w.open_cases, 0)}
          tone="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KPIStatCard
          label="Sensitive Categories"
          value={categories.filter((c) => c.sensitive || c.identity_hiding).length}
          tone="rose"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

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
        <DataTable
          data={matrix}
          columns={columns}
          rowKey={(r) => r.department_id}
          loading={loading}
          pageSize={20}
        />
      )}
    </div>
  );
}
