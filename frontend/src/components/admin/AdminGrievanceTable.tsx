import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import type { GrievanceCase } from '../../types/grievance';
import {
  AdminPriorityBadge,
  AdminSlaBadge,
  AdminStatusBadge,
  ProvenanceTag,
} from './AdminBadges';

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

interface AdminGrievanceTableProps {
  items: GrievanceCase[];
  getDetailHref: (item: GrievanceCase) => string;
  pageSize?: number;
  emptyMessage?: string;
  showAssignee?: boolean;
}

export function AdminGrievanceTable({
  items,
  getDetailHref,
  pageSize = 10,
  emptyMessage = 'No grievances match the current filters.',
  showAssignee = false,
}: AdminGrievanceTableProps) {
  const [page, setPage] = useState(1);

  const totalPages = Math.max(Math.ceil(items.length / pageSize), 1);
  const safePage = Math.min(page, totalPages);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
        <FileText className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-[#556977]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DDE3E6] bg-white">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
            <tr>
              <th className="px-3 py-2.5">Complaint ID</th>
              <th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Location</th>
              <th className="px-3 py-2.5">Submitted</th>
              <th className="px-3 py-2.5">Priority</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">SLA</th>
              {showAssignee ? <th className="px-3 py-2.5">Assignee</th> : null}
              <th className="px-3 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F4]">
            {pageItems.map((item) => {
              const loc = [item.broad_location_locality, item.broad_location_taluka]
                .filter(Boolean)
                .join(', ');
              return (
                <tr key={item.grievance_id} className="transition-colors hover:bg-[#F8FAFB]">
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-mono font-bold text-[#0E7478]">
                        {item.public_reference}
                      </span>
                      {item.sensitive ? <ProvenanceTag kind="protected" /> : null}
                    </div>
                  </td>
                  <td className="max-w-[165px] px-3 py-3">
                    <p className="truncate font-semibold text-[#0F354D]">{item.category_label}</p>
                    {item.subcategory_label ? (
                      <p className="truncate text-[11px] text-[#647885]">{item.subcategory_label}</p>
                    ) : null}
                  </td>
                  <td className="max-w-[130px] truncate px-3 py-3 text-[#334A59]">
                    {item.identity_hiding ? 'Protected' : loc || '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-[#556977]">
                    {fmtDate(item.created_at)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <AdminPriorityBadge urgency={item.urgency} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <AdminStatusBadge status={item.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <AdminSlaBadge
                      dueAt={item.due_at}
                      status={item.status}
                      remainingHours={item.sla_prediction?.remaining_hours ?? null}
                    />
                  </td>
                  {showAssignee ? (
                    <td className="max-w-[115px] truncate px-3 py-3 text-[#556977]">
                      {item.assignee_id || 'Unassigned'}
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap px-3 py-3 text-right">
                    <Link
                      to={getDetailHref(item)}
                      className="inline-flex items-center gap-1 font-semibold text-[#0E7478] hover:underline"
                    >
                      <span>Open</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-[#EEF2F4] md:hidden">
        {pageItems.map((item) => {
          const loc = [item.broad_location_locality, item.broad_location_taluka]
            .filter(Boolean)
            .join(', ');
          return (
            <Link
              key={item.grievance_id}
              to={getDetailHref(item)}
              className="block p-4 transition-colors hover:bg-[#F8FAFB]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#0E7478]">
                  {item.public_reference}
                </span>
                <AdminStatusBadge status={item.status} />
              </div>
              <p className="mt-1.5 text-sm font-semibold text-[#0F354D]">{item.category_label}</p>
              <p className="mt-0.5 text-xs text-[#556977]">
                {item.identity_hiding ? 'Protected' : loc || '—'} · {fmtDate(item.created_at)}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <AdminPriorityBadge urgency={item.urgency} />
                <AdminSlaBadge
                  dueAt={item.due_at}
                  status={item.status}
                  remainingHours={item.sla_prediction?.remaining_hours ?? null}
                />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Pagination Footer */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-[#E7ECEE] bg-[#F8FAFB] px-4 py-2.5 text-xs text-[#556977]">
          <span>
            Page <strong>{safePage}</strong> of <strong>{totalPages}</strong> ({items.length} total)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD6DC] bg-white text-[#0F354D] disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#CBD6DC] bg-white text-[#0F354D] disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
