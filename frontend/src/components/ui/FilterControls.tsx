import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchInput({ value, onChange, placeholder, className = '' }: SearchInputProps) {
  const { t } = useLanguage();
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#D8DCEB]/50" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t.ui.searchPlaceholder}
        aria-label={placeholder ?? t.ui.searchPlaceholder}
        className="w-full rounded-xl border border-indigo-200 bg-white/90 py-2 pl-9 pr-8 text-sm text-[#0B1026] placeholder:text-slate-400 focus:border-violet-400 focus:outline-none dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF] dark:placeholder:text-[#D8DCEB]/45"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-[#F5F3FF]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterDropdownProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  allLabel: string;
}

export function FilterDropdown({ label, value, options, onChange, allLabel }: FilterDropdownProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-xl border border-indigo-200 bg-white/90 px-3 py-2 text-xs font-medium text-[#0B1026] focus:border-violet-400 focus:outline-none dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
    >
      <option value="">{allLabel}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

interface DateRangeFilterProps {
  fromDate: string;
  toDate: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}

export function DateRangeFilter({
  fromDate,
  toDate,
  onFromChange,
  onToChange,
}: DateRangeFilterProps) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-[#D8DCEB]/75">
        <span>{t.ui.dateFrom}</span>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => onFromChange(e.target.value)}
          className="rounded-xl border border-indigo-200 bg-white/90 px-2.5 py-1.5 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
        />
      </label>
      <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-[#D8DCEB]/75">
        <span>{t.ui.dateTo}</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => onToChange(e.target.value)}
          className="rounded-xl border border-indigo-200 bg-white/90 px-2.5 py-1.5 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
        />
      </label>
    </div>
  );
}

interface PaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, totalItems, onPageChange }: PaginationProps) {
  const { t } = useLanguage();
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-indigo-200/70 pt-3 text-xs text-slate-600 dark:border-violet-400/20 dark:text-[#D8DCEB]/75">
      <span>
        {t.ui.showingRange} {start}-{end} {t.ui.of} {totalItems} {t.ui.items}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2.5 py-1 font-medium hover:bg-indigo-50 disabled:opacity-40 dark:border-violet-400/25 dark:hover:bg-violet-500/15"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          {t.ui.previous}
        </button>
        <span className="px-2 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2.5 py-1 font-medium hover:bg-indigo-50 disabled:opacity-40 dark:border-violet-400/25 dark:hover:bg-violet-500/15"
        >
          {t.ui.next}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
