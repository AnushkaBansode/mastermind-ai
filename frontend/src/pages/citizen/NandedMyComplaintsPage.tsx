import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, FileText, Loader2, PlusCircle, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { ApiError } from '../../services/apiClient';
import {
  addCitizenTrackedReference,
  getCitizenTrackedReferences,
} from '../../services/citizenSessionStore';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase, GrievanceStatus } from '../../types/grievance';
import { CitizenStatusPill } from '../../components/citizen/CitizenStatusPill';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';

const STATUSES: GrievanceStatus[] = [
  'SUBMITTED',
  'TRIAGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_FOR_CITIZEN',
  'HUMAN_REVIEW',
  'RESOLVED',
  'CLOSED',
];

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function NandedMyComplaintsPage() {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].complaints;

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | GrievanceStatus>('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const [refInput, setRefInput] = useState('');
  const [refBusy, setRefBusy] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    const refs = getCitizenTrackedReferences(user?.sessionId);
    try {
      const rows = await Promise.all(
        refs.map((ref) => grievanceService.getGrievanceByReference(ref).catch(() => null))
      );
      setCases(rows.filter((c): c is GrievanceCase => c !== null));
    } finally {
      setLoading(false);
    }
  }, [user?.sessionId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleLookup = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = refInput.trim();
    if (!cleaned) return;
    setRefBusy(true);
    setRefError(null);
    try {
      const found = await grievanceService.getGrievanceByReference(cleaned);
      if (!found) {
        setRefError(copy.lookupNotFound);
        return;
      }
      addCitizenTrackedReference(user?.sessionId, found.public_reference);
      setCases((prev) => [
        found,
        ...prev.filter((c) => c.public_reference.toUpperCase() !== found.public_reference.toUpperCase()),
      ]);
      setRefInput('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setRefError(copy.lookupForbidden);
      } else {
        setRefError(copy.lookupNotFound);
      }
    } finally {
      setRefBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = cases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.public_reference.toLowerCase().includes(q) ||
        c.category_label.toLowerCase().includes(q) ||
        (c.ai_summary || c.description).toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) =>
      sortOrder === 'newest'
        ? Date.parse(b.created_at) - Date.parse(a.created_at)
        : Date.parse(a.created_at) - Date.parse(b.created_at)
    );
  }, [cases, search, statusFilter, sortOrder]);

  return (
    <NandedCitizenLayout>
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
            {copy.pageTitle}
          </h1>
          <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>
        </div>
        <Link
          to="/citizen/submit"
          className="hc-btn-primary inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#0E7478] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5D60]"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>{copy.submitCta}</span>
        </Link>
      </div>

      {/* Add Reference Lookup */}
      <form
        onSubmit={handleLookup}
        className="hc-card mt-6 rounded-2xl border border-[#DDE3E6] bg-white p-4"
      >
        <label htmlFor="mc-lookup" className="hc-text mb-2 block text-xs font-semibold text-[#0F354D]">
          {copy.lookupLabel}
        </label>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            id="mc-lookup"
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            placeholder={copy.lookupPlaceholder}
            className="hc-surface flex-1 rounded-xl border border-[#CBD6DC] bg-white px-4 py-2 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
          />
          <button
            type="submit"
            disabled={refBusy || !refInput.trim()}
            className="hc-btn-secondary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#0F354D]/25 bg-white px-4 py-2 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6] disabled:opacity-50"
          >
            {refBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{copy.lookupBtn}</span>
          </button>
        </div>
        {refError ? (
          <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-rose-700">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{refError}</span>
          </p>
        ) : null}
      </form>

      {/* Search, Status Filter & Sort */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-6">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8E9B]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={copy.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white py-2.5 pl-10 pr-4 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | GrievanceStatus)}
          className="hc-surface rounded-xl border border-[#CBD6DC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1A2B36] focus:border-[#0E7478] focus:outline-none sm:col-span-3"
        >
          <option value="ALL">{copy.filterAll}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.statuses[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort complaints"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
          className="hc-surface rounded-xl border border-[#CBD6DC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1A2B36] focus:border-[#0E7478] focus:outline-none sm:col-span-3"
        >
          <option value="newest">{copy.sortNewest}</option>
          <option value="oldest">{copy.sortOldest}</option>
        </select>
      </div>

      {/* Results */}
      <div className="mt-5">
        {loading ? (
          <div role="status" className="hc-card flex items-center justify-center gap-2 rounded-2xl border border-[#DDE3E6] bg-white py-14 text-sm text-[#556977]">
            <Loader2 className="h-5 w-5 animate-spin text-[#0E7478]" aria-hidden="true" />
            <span>Loading...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="hc-card rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
            <h2 className="hc-text mt-3 text-base font-bold text-[#0F354D]">{copy.emptyTitle}</h2>
            <p className="hc-muted mx-auto mt-1 max-w-sm text-xs text-[#556977]">{copy.emptyBody}</p>
          </div>
        ) : (
          <>
            <div className="hc-card hidden overflow-hidden rounded-2xl border border-[#DDE3E6] bg-white md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] text-xs font-semibold uppercase tracking-wider text-[#556977]">
                    <tr>
                      <th className="px-4 py-3">{copy.columns.ref}</th>
                      <th className="px-4 py-3">{copy.columns.category}</th>
                      <th className="px-4 py-3">{copy.columns.submitted}</th>
                      <th className="px-4 py-3">{copy.columns.status}</th>
                      <th className="px-4 py-3">{copy.columns.updated}</th>
                      <th className="px-4 py-3 text-right">{copy.columns.action}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F4]">
                    {filtered.map((item) => {
                      const updated =
                        item.status_history.length > 0
                          ? item.status_history[item.status_history.length - 1].timestamp
                          : item.created_at;
                      return (
                        <tr key={item.public_reference} className="hover:bg-[#F8FAFB]">
                          <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-bold text-[#0E7478]">
                            {item.public_reference}
                          </td>
                          <td className="max-w-[240px] truncate px-4 py-3.5 font-medium text-[#0F354D]">
                            {item.category_label}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#556977]">
                            {fmtDate(item.created_at)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <CitizenStatusPill status={item.status} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#556977]">
                            {fmtDate(updated)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <Link
                              to={`/citizen/track/${encodeURIComponent(item.public_reference)}`}
                              className="hc-accent inline-flex items-center gap-1 text-xs font-semibold text-[#0E7478] hover:underline"
                            >
                              <span>{copy.viewDetails}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3 md:hidden">
              {filtered.map((item) => (
                <Link
                  key={item.public_reference}
                  to={`/citizen/track/${encodeURIComponent(item.public_reference)}`}
                  className="hc-card block rounded-2xl border border-[#DDE3E6] bg-white p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0E7478]">
                      {item.public_reference}
                    </span>
                    <CitizenStatusPill status={item.status} />
                  </div>
                  <p className="hc-text mt-2 text-sm font-semibold text-[#0F354D]">
                    {item.category_label}
                  </p>
                  <p className="hc-muted mt-1 text-xs text-[#647885]">
                    {fmtDate(item.created_at)}
                  </p>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      <p className="hc-muted mt-6 text-xs text-[#647885]">{copy.sessionNote}</p>
    </NandedCitizenLayout>
  );
}
