import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Pagination } from './FilterControls';
import { EmptyState, LoadingSkeleton } from './StateViews';
import { useLanguage } from '../../context/LanguageContext';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  initialSortKey?: string;
  initialSortDir?: 'asc' | 'desc';
}

export function DataTable<T>({
  data,
  columns,
  rowKey,
  loading = false,
  emptyTitle,
  emptyDescription,
  onRowClick,
  pageSize = 10,
  initialSortKey,
  initialSortDir = 'desc',
}: DataTableProps<T>) {
  const { t } = useLanguage();
  const [sortKey, setSortKey] = useState<string | null>(initialSortKey ?? null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(initialSortDir);
  const [page, setPage] = useState(1);

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return data;
    const extractor = col.sortValue;
    return [...data].sort((a, b) => {
      const av = extractor(a);
      const bv = extractor(b);
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [columns, data, sortDir, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sortedData.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    if (sortKey === col.key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(col.key);
      setSortDir('asc');
    }
    setPage(1);
  };

  if (loading) {
    return <LoadingSkeleton variant="table" />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle ?? t.ui.noMatches} description={emptyDescription} />;
  }

  return (
    <div className="midnights-card rounded-2xl p-4 sm:p-5">
      <div className="midnights-scroll overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className="border-b border-indigo-200/80 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:border-violet-400/20 dark:text-[#D8DCEB]/75">
              {columns.map((col) => {
                const sortable = Boolean(col.sortValue);
                const isActive = sortKey === col.key;
                return (
                  <th key={col.key} className={`px-3 py-3 ${col.className ?? ''}`}>
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className="inline-flex items-center gap-1 font-semibold uppercase tracking-[0.12em] hover:text-indigo-700 dark:hover:text-violet-300"
                      >
                        <span>{col.header}</span>
                        {isActive ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3" />
                          ) : (
                            <ArrowDown className="h-3 w-3" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-100/80 dark:divide-violet-400/15">
            {pageRows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={
                  onRowClick
                    ? 'cursor-pointer transition hover:bg-indigo-50/75 dark:hover:bg-violet-500/10'
                    : 'transition hover:bg-indigo-50/40 dark:hover:bg-violet-500/5'
                }
              >
                {columns.map((col) => (
                  <td key={col.key} className={`px-3 py-3 align-top ${col.className ?? ''}`}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sortedData.length > pageSize && (
        <div className="mt-3">
          <Pagination
            page={safePage}
            pageSize={pageSize}
            totalItems={sortedData.length}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
