import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { USP_COPY } from '../../i18n/uspCopy';
import { ApiError } from '../../services/apiClient';
import { addCitizenTrackedReference } from '../../services/citizenSessionStore';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { CitizenStatusPill } from '../../components/citizen/CitizenStatusPill';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NandedTrackComplaintPage() {
  const { referenceId } = useParams<{ referenceId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].track;
  const uspTrack = USP_COPY[language].tracking;

  const [query, setQuery] = useState(referenceId ?? '');
  const [grievance, setGrievance] = useState<GrievanceCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const fetchByRef = useCallback(
    async (ref: string) => {
      const cleaned = ref.trim();
      if (!cleaned) return;
      setLoading(true);
      setErrorText(null);
      try {
        const result = await grievanceService.getGrievanceByReference(cleaned);
        if (!result) {
          setGrievance(null);
          setErrorText(copy.notFound);
          return;
        }
        addCitizenTrackedReference(user?.sessionId, result.public_reference);
        setGrievance(result);
      } catch (err) {
        setGrievance(null);
        if (err instanceof ApiError && err.status === 403) {
          setErrorText(copy.forbidden);
        } else {
          setErrorText(copy.notFound);
        }
      } finally {
        setLoading(false);
      }
    },
    [user?.sessionId, copy.forbidden, copy.notFound]
  );

  useEffect(() => {
    if (referenceId) {
      setQuery(referenceId);
      void fetchByRef(referenceId);
    }
  }, [referenceId, fetchByRef]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    navigate(`/citizen/track/${encodeURIComponent(cleaned)}`);
    void fetchByRef(cleaned);
  };

  return (
    <NandedCitizenLayout>
      <div>
        <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
          {copy.pageTitle}
        </h1>
        <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="hc-card mt-6 flex flex-col gap-3 rounded-2xl border border-[#DDE3E6] bg-white p-4 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8E9B]"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label={copy.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white py-2.5 pl-10 pr-4 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="hc-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0E7478] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5D60] disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
          <span>{copy.searchBtn}</span>
        </button>
      </form>

      {errorText ? (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{errorText}</span>
        </div>
      ) : null}

      {!grievance && !loading && !errorText ? (
        <div className="hc-card mt-6 rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
          <Search className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <h2 className="hc-text mt-3 text-base font-bold text-[#0F354D]">{copy.noCaseTitle}</h2>
          <p className="hc-muted mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#556977]">
            {copy.noCaseBody}
          </p>
        </div>
      ) : null}

      {grievance ? (
        <div className="mt-6 space-y-6">
          {/* Case Summary */}
          <section className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-bold text-[#0E7478]">
                  {grievance.public_reference}
                </p>
                <h2 className="hc-text mt-1 text-xl font-extrabold text-[#0F354D]">
                  {grievance.ai_summary || grievance.description}
                </h2>
              </div>
              <CitizenStatusPill status={grievance.status} />
            </div>

            {grievance.sensitive || grievance.identity_hiding ? (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.protectedBadge}</span>
              </div>
            ) : null}

            <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E7ECEE] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="font-medium text-[#556977]">{copy.submittedOn}</dt>
                <dd className="mt-1 font-bold text-[#0F354D]">{formatDateTime(grievance.created_at)}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#556977]">{copy.category}</dt>
                <dd className="mt-1 font-bold text-[#0F354D]">{grievance.category_label}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#556977]">{copy.department}</dt>
                <dd className="mt-1 font-bold text-[#0F354D]">{grievance.department_name}</dd>
              </div>
              <div>
                <dt className="font-medium text-[#556977]">{copy.slaDue}</dt>
                <dd className="mt-1 flex items-center gap-1 font-bold text-[#0F354D]">
                  <Clock className="h-3.5 w-3.5 text-[#0E7478]" aria-hidden="true" />
                  <span>{grievance.due_at ? formatDateTime(grievance.due_at) : '—'}</span>
                </dd>
              </div>
            </dl>

            {grievance.status === 'RESOLVED' ? (
              <div className="mt-5 border-t border-[#E7ECEE] pt-4">
                <Link
                  to={`/citizen/feedback?ref=${encodeURIComponent(grievance.public_reference)}`}
                  className="hc-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0E7478] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B5D60]"
                >
                  <span>{copy.openFeedbackBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </section>

          {/* Actual Backend Chronological Timeline (plain citizen language, NO fabricated events) */}
          <section className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-6">
            <h2 className="hc-text text-base font-bold text-[#0F354D]">{copy.timelineTitle}</h2>

            {/* Action Required Highlight (only when backend status calls for citizen response) */}
            {grievance.status === 'WAITING_FOR_CITIZEN' || grievance.status === 'RESOLVED' ? (
              <div className="mt-4 rounded-xl border border-[#B7DDE0] bg-[#EAF4F5] p-3.5 text-xs text-[#0F354D]">
                <p className="font-bold">{uspTrack.actionRequiredLabel}</p>
                <p className="mt-0.5 leading-relaxed">
                  {grievance.status === 'RESOLVED'
                    ? uspTrack.actionVerifyResolution
                    : uspTrack.actionWaitingCitizen}
                </p>
              </div>
            ) : null}

            {grievance.status_history.length === 0 ? (
              <p className="hc-muted mt-4 text-sm text-[#556977]">{uspTrack.noUpdateYet}</p>
            ) : (
              <ol className="mt-5 space-y-5 border-l-2 border-[#B7DDE0] pl-5">
                {grievance.status_history.map((evt, idx) => {
                  const stage = uspTrack.plainStages[evt.status];
                  return (
                    <li key={`${evt.status}-${evt.timestamp}-${idx}`} className="relative">
                      <span
                        className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#0E7478]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="hc-text text-sm font-bold text-[#0F354D]">
                          {stage?.title ?? t.statuses[evt.status]}
                        </span>
                        <span className="hc-muted text-xs text-[#647885]">
                          {formatDateTime(evt.timestamp)}
                        </span>
                      </div>
                      {stage?.meaning ? (
                        <p className="hc-muted mt-0.5 text-xs text-[#334A59]">{stage.meaning}</p>
                      ) : null}
                      {evt.note ? (
                        <p className="hc-muted mt-1 rounded-lg bg-[#F8FAFB] px-3 py-1.5 text-xs text-[#556977]">
                          <strong className="font-semibold text-[#0F354D]">
                            {uspTrack.backendEventLabel}:
                          </strong>{' '}
                          {evt.note}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      ) : null}
    </NandedCitizenLayout>
  );
}
