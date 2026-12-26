import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { filterByDateRange, isOverdue, type DateRangeKey } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import { AdminGrievanceTable } from '../../components/admin/AdminGrievanceTable';

export function DepartmentGrievancesPage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const [searchParams, setSearchParams] = useSearchParams();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? 'all');
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('category') ?? 'all');
  const [assigneeFilter, setAssigneeFilter] = useState(() => searchParams.get('assignee') ?? 'all');
  const [dateRange, setDateRange] = useState<DateRangeKey>('all');

  useEffect(() => {
    const pStatus = searchParams.get('status');
    const pCat = searchParams.get('category');
    const pAssignee = searchParams.get('assignee');
    const pQ = searchParams.get('q');
    if (pStatus !== null) setStatusFilter(pStatus);
    if (pCat !== null) setCategoryFilter(pCat);
    if (pAssignee !== null) setAssigneeFilter(pAssignee);
    if (pQ !== null) setQuery(pQ);
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listGrievances()
        : await grievanceService.listGrievances('SUPERVISOR');
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch department grievances.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = useMemo(
    () => Array.from(new Set(cases.map((c) => c.category_label).filter(Boolean))).sort(),
    [cases]
  );

  const filtered = useMemo(() => {
    let list = filterByDateRange(cases, dateRange);
    if (statusFilter === 'overdue') {
      list = list.filter(isOverdue);
    } else if (statusFilter === 'pending') {
      list = list.filter(
        (c) => !isOverdue(c) && ['DRAFT', 'SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(c.status)
      );
    } else if (statusFilter === 'in_progress') {
      list = list.filter(
        (c) =>
          !isOverdue(c) &&
          ['IN_PROGRESS', 'WAITING_FOR_CITIZEN', 'HUMAN_REVIEW'].includes(c.status)
      );
    } else if (statusFilter === 'RESOLVED') {
      list = list.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED');
    } else if (statusFilter !== 'all') {
      list = list.filter((c) => c.status === statusFilter);
    }
    if (categoryFilter !== 'all') {
      list = list.filter(
        (c) => (c.category_label || 'Uncategorized').split('—')[0].trim() === categoryFilter
      );
    }
    if (assigneeFilter !== 'all') {
      list = list.filter((c) => (c.assignee_id ?? 'Unassigned') === assigneeFilter);
    }
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.public_reference.toLowerCase().includes(q) ||
          c.category_label.toLowerCase().includes(q) ||
          (c.assignee_id ?? '').toLowerCase().includes(q) ||
          c.broad_location_locality.toLowerCase().includes(q) ||
          c.broad_location_taluka.toLowerCase().includes(q)
      );
    }
    return list;
  }, [cases, dateRange, statusFilter, categoryFilter, assigneeFilter, query]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    dateRange !== 'all' ||
    query.trim().length > 0;

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setAssigneeFilter('all');
    setDateRange('all');
    setSearchParams({}, { replace: true });
  };

  return (
    <DepartmentLayout
      title="All Department Grievances"
      subtitle="Authorized department-wide register with privacy masking for protected records."
    >
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DDE3E6] bg-white p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, category, assignee, locality, or taluka..."
            aria-label="Search department grievances"
            className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] pl-9 pr-3 text-sm focus:border-[#0E7478] focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium focus:border-[#0E7478] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending (On Track)</option>
            <option value="in_progress">In Progress (On Track)</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress (Exact)</option>
            <option value="WAITING_FOR_CITIZEN">Awaiting Citizen</option>
            <option value="HUMAN_REVIEW">Human Review</option>
            <option value="overdue">Overdue</option>
            <option value="RESOLVED">Resolved / Closed</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium focus:border-[#0E7478] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
            aria-label="Filter by date range"
            className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium focus:border-[#0E7478] focus:outline-none"
          >
            <option value="all">All Dates</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] px-3 text-xs font-semibold text-[#334A59] hover:bg-[#EEF2F4]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear</span>
            </button>
          ) : null}
        </div>
      </div>

      {assigneeFilter !== 'all' ? (
        <p className="text-xs font-medium text-[#334A59]">
          Filtered by assignee: <strong className="font-mono text-[#0F354D]">{assigneeFilter}</strong>
        </p>
      ) : null}

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2 rounded-2xl bg-white p-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 animate-pulse rounded-lg bg-[#F1F5F6]" />
          ))}
        </div>
      ) : (
        <AdminGrievanceTable
          items={filtered}
          getDetailHref={(item) => `${preview.basePath}/department/grievances/${encodeURIComponent(item.public_reference)}`}
          showAssignee
        />
      )}
    </DepartmentLayout>
  );
}
