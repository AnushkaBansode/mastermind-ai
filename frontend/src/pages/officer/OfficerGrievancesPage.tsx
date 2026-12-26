import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Filter, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { filterByDateRange, isOverdue, type DateRangeKey } from '../../services/adminAnalytics';
import type { GrievanceCase } from '../../types/grievance';
import { OfficerLayout } from '../../components/officer/OfficerLayout';
import { AdminGrievanceTable } from '../../components/admin/AdminGrievanceTable';

type QueueFilter =
  | 'all'
  | 'mine'
  | 'pending'
  | 'in_progress'
  | 'waiting_citizen'
  | 'overdue'
  | 'high_priority';

type SortKey = 'urgency_sla' | 'newest' | 'oldest';

export function OfficerGrievancesPage() {
  const { user } = useAuth();
  const preview = useDevPreview();
  const activeActorId = preview.adapter?.actorId ?? user?.actorId;
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateRange, setDateRange] = useState<DateRangeKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('urgency_sla');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listGrievances()
        : await grievanceService.listGrievances('OFFICER');
      const scoped =
        !preview.adapter && user?.departmentId
          ? rows.filter((r) => r.department_id === user.departmentId || r.assignee_id === user.actorId)
          : rows;
      setCases(scoped);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch grievances.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter, user?.actorId, user?.departmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const categories = useMemo(() => {
    return Array.from(new Set(cases.map((c) => c.category_label).filter(Boolean))).sort();
  }, [cases]);

  const filtered = useMemo(() => {
    let list = filterByDateRange(cases, dateRange);

    if (queueFilter === 'mine' && activeActorId) {
      list = list.filter((c) => c.assignee_id === activeActorId);
    } else if (queueFilter === 'pending') {
      list = list.filter((c) => ['DRAFT', 'SUBMITTED', 'TRIAGED', 'ASSIGNED'].includes(c.status));
    } else if (queueFilter === 'in_progress') {
      list = list.filter((c) => c.status === 'IN_PROGRESS' || c.status === 'HUMAN_REVIEW');
    } else if (queueFilter === 'waiting_citizen') {
      list = list.filter((c) => c.status === 'WAITING_FOR_CITIZEN');
    } else if (queueFilter === 'overdue') {
      list = list.filter(isOverdue);
    } else if (queueFilter === 'high_priority') {
      list = list.filter((c) => c.urgency === 'high');
    }

    if (categoryFilter !== 'all') {
      list = list.filter((c) => c.category_label === categoryFilter);
    }

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.public_reference.toLowerCase().includes(q) ||
          c.category_label.toLowerCase().includes(q) ||
          c.subcategory_label.toLowerCase().includes(q) ||
          c.broad_location_locality.toLowerCase().includes(q) ||
          c.broad_location_taluka.toLowerCase().includes(q)
      );
    }

    const urgencyRank = { high: 0, medium: 1, low: 2 };
    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return Date.parse(b.created_at) - Date.parse(a.created_at);
      if (sortBy === 'oldest') return Date.parse(a.created_at) - Date.parse(b.created_at);
      const aOver = isOverdue(a) ? 0 : 1;
      const bOver = isOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
        return urgencyRank[a.urgency] - urgencyRank[b.urgency];
      }
      const aDue = a.due_at ? Date.parse(a.due_at) : Number.MAX_SAFE_INTEGER;
      const bDue = b.due_at ? Date.parse(b.due_at) : Number.MAX_SAFE_INTEGER;
      return aDue - bDue;
    });
  }, [cases, dateRange, queueFilter, categoryFilter, query, sortBy, activeActorId]);

  const filterChips: Array<{ key: QueueFilter; label: string }> = [
    { key: 'all', label: 'All Authorized' },
    { key: 'mine', label: 'My Assigned' },
    { key: 'pending', label: 'Pending' },
    { key: 'in_progress', label: 'In Progress' },
    { key: 'waiting_citizen', label: 'Awaiting Citizen' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'high_priority', label: 'High Priority' },
  ];

  return (
    <OfficerLayout
      title="Complaint Work Queue"
      subtitle="Search, filter, and prioritize grievances within your authorized scope."
    >
      {/* Controls */}
      <div className="space-y-3 rounded-2xl border border-[#DDE3E6] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647885]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by complaint ID, category, locality, or taluka..."
              aria-label="Search grievances"
              className="min-h-[40px] w-full rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] pl-9 pr-3 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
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
              className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
            >
              <option value="all">All Dates</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort complaints"
              className="min-h-[40px] rounded-xl border border-[#CBD6DC] bg-white px-3 text-xs font-medium text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
            >
              <option value="urgency_sla">Sort: Urgency &amp; SLA</option>
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
            </select>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              aria-label="Refresh work queue"
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#CBD6DC] bg-white px-3 text-[#0F354D] hover:bg-[#F1F5F6]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1" role="group" aria-label="Status filters">
          <Filter className="mr-1 h-3.5 w-3.5 text-[#647885]" aria-hidden="true" />
          {filterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setQueueFilter(chip.key)}
              className={`min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors ${
                queueFilter === chip.key
                  ? 'bg-[#0F354D] text-white'
                  : 'bg-[#F1F5F6] text-[#334A59] hover:bg-[#E2E8EC]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-2 rounded-2xl border border-[#DDE3E6] bg-white p-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-12 animate-pulse rounded-lg bg-[#F1F5F6]" />
          ))}
        </div>
      ) : (
        <>
          <p className="text-xs font-medium text-[#556977]">
            Showing <strong className="text-[#0F354D]">{filtered.length}</strong> grievance
            {filtered.length === 1 ? '' : 's'}
          </p>
          <AdminGrievanceTable
            items={filtered}
            getDetailHref={(item) => `${preview.basePath}/officer/grievances/${encodeURIComponent(item.public_reference)}`}
            showAssignee
          />
        </>
      )}
    </OfficerLayout>
  );
}
