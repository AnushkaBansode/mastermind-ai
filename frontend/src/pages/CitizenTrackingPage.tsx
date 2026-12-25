import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Bell, History, Lock, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getLastPublicReference, isDemoPreviewEnabled } from '../services/apiClient';
import { grievanceService } from '../services/grievanceService';
import type { GrievanceCase } from '../types/grievance';
import { SensitiveLockBadge, StatusChip } from '../components/common/StatusBadges';
import {
  DuplicateClusterCard,
  ExplainabilityPanel,
  PrecedentEvidenceList,
} from '../components/explainability/ExplainabilityWidgets';
import { SlaRiskCard } from '../components/sla/SlaRiskCard';
import {
  CelestialEmptyState,
  HeadingStarAccent,
  HeroConstellationCorner,
  SectionSparkleDivider,
} from '../components/common/CelestialDecor';
import { Breadcrumbs, UnavailableBanner } from '../components/ui';

const PREVIEW_REFERENCES = ['GRV-PREVIEW-001', 'GRV-PREVIEW-002', 'GRV-PREVIEW-003'];

export function CitizenTrackingPage() {
  const { referenceId } = useParams<{ referenceId?: string }>();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const showPreviewRefs = isDemoPreviewEnabled();

  const [query, setQuery] = useState(
    referenceId ?? getLastPublicReference() ?? (showPreviewRefs ? 'GRV-PREVIEW-001' : '')
  );
  const [grievance, setGrievance] = useState<GrievanceCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchCase = async (ref: string) => {
    if (!ref.trim()) return;
    setLoading(true);
    setSearched(true);
    setErrorMessage(null);
    try {
      const result = await grievanceService.getGrievanceByReference(ref);
      setGrievance(result);
    } catch (err) {
      setGrievance(null);
      setErrorMessage(err instanceof Error ? err.message : 'Unable to retrieve grievance status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialRef =
      referenceId ?? getLastPublicReference() ?? (showPreviewRefs ? 'GRV-PREVIEW-001' : '');
    setQuery(initialRef);
    if (initialRef) {
      void fetchCase(initialRef);
    }
  }, [referenceId, showPreviewRefs]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/citizen/track-grievance/${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.citizen.name, to: '/citizen/dashboard' },
          { label: t.portals.citizen.nav.track },
        ]}
      />
      <section className="midnights-hero chess-grid-subtle group relative overflow-hidden rounded-2xl p-6">
        <HeroConstellationCorner />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.tracking.pageTitle}
            </h1>
            <HeadingStarAccent />
          </div>
          <p className="mt-1 text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">
            {t.tracking.pageSubtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <label htmlFor="tracking-ref-input" className="sr-only">
            {t.tracking.searchPlaceholder}
          </label>
          <input
            id="tracking-ref-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.tracking.searchPlaceholder}
            className="flex-1 rounded-xl border border-[#818CF8]/35 bg-white px-4 py-2.5 text-sm text-[#0B1026] placeholder:text-[#171B3D]/45 focus:border-[#A78BFA] focus:ring-2 focus:ring-[#A78BFA]/20 focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#A78BFA]/50 bg-[#171B3D] px-5 py-2.5 text-sm font-semibold text-[#F5F3FF] transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>{t.tracking.searchButton}</span>
          </button>
        </form>

        {showPreviewRefs ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#171B3D]/70 dark:text-[#D8DCEB]/75">{t.tracking.quickSamplesLabel}</span>
            {PREVIEW_REFERENCES.map((ref) => (
              <button
                key={ref}
                type="button"
                onClick={() => navigate(`/track/${ref}`)}
                className="rounded-md border border-[#818CF8]/35 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#171B3D] transition-colors hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB] dark:hover:border-[#A78BFA] dark:hover:text-[#F5F3FF]"
              >
                {ref}
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">{t.common.loading}</p>
      ) : null}

      {!loading && !errorMessage && searched && !grievance ? (
        <CelestialEmptyState
          title={t.tracking.notFoundTitle}
          description={t.tracking.notFoundBody}
        />
      ) : null}

      {!loading && grievance ? (
        <div className="space-y-6">
          {/* Case Summary */}
          <section className="midnights-card rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[#171B3D]/65 dark:text-[#A78BFA]">
                  {t.tracking.summaryReference}
                </span>
                <h2 className="font-mono text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                  {grievance.public_reference}
                </h2>
                <p className="mt-1.5 text-sm text-[#171B3D]/90 dark:text-[#D8DCEB]">
                  {grievance.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusChip status={grievance.status} />
                {grievance.identity_hiding ? (
                  <SensitiveLockBadge label={t.tracking.privacyMaskBadge} />
                ) : null}
              </div>
            </div>

            <dl className="midnights-subcard mt-5 grid gap-3 rounded-xl p-4 text-xs sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <dt className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summaryDepartment}</dt>
                <dd className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {grievance.department_name}
                </dd>
              </div>
              <div>
                <dt className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summarySubmitted}</dt>
                <dd className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {new Date(grievance.created_at).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summaryDeadline}</dt>
                <dd className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {grievance.due_at ? new Date(grievance.due_at).toLocaleString() : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.intake.fieldLocality}</dt>
                <dd className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {grievance.broad_location_locality}
                </dd>
              </div>
              <div>
                <dt className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summaryIncident}</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#4C1D95] dark:text-[#A78BFA]">
                  {grievance.root_incident_id ?? '—'}
                </dd>
              </div>
            </dl>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Status Timeline */}
            <section className="midnights-card rounded-2xl p-5">
              <div className="mb-3 flex items-center gap-2">
                <History className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {t.tracking.timelineTitle}
                </h3>
              </div>
              <ol className="space-y-3">
                {grievance.status_history.map((entry, idx) => (
                  <li key={`${entry.status}-${idx}`} className="midnights-subcard rounded-xl p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusChip status={entry.status} />
                      <span className="text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2 text-[#171B3D]/90 dark:text-[#D8DCEB]">{entry.note}</p>
                  </li>
                ))}
              </ol>
            </section>

            {/* Simulated Notifications */}
            <section className="midnights-card rounded-2xl p-5">
              <div className="mb-3 flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {t.tracking.notificationsTitle}
                </h3>
              </div>
              {grievance.notifications.length === 0 ? (
                <p className="text-xs text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
              ) : (
                <ul className="space-y-2.5">
                  {grievance.notifications.map((notif) => (
                    <li key={notif.notification_id} className="midnights-subcard rounded-xl p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4C1D95] dark:text-[#E9D5FF]">
                            {notif.channel}
                          </span>
                          {notif.event_type ? (
                            <span className="rounded border border-[#818CF8]/35 bg-[#F5F3FF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#171B3D] dark:border-[#A78BFA]/25 dark:bg-[#171B3D] dark:text-[#D8DCEB]">
                              {notif.event_type}
                            </span>
                          ) : null}
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#4C1D95] dark:text-[#A78BFA]">
                            SIMULATED
                          </span>
                        </div>
                        <span className="text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                          {new Date(notif.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-2 text-[#171B3D]/90 dark:text-[#D8DCEB]">
                        {notif.payload_redacted}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <SectionSparkleDivider />

          <SlaRiskCard prediction={grievance.sla_prediction} />
          <ExplainabilityPanel data={grievance.explainability} />
          {grievance.precedents.length > 0 ? (
            <PrecedentEvidenceList precedents={grievance.precedents} />
          ) : null}
          {grievance.root_incident_id || grievance.duplicate_candidates.length > 0 ? (
            <DuplicateClusterCard
              rootIncidentId={grievance.root_incident_id}
              candidates={grievance.duplicate_candidates}
            />
          ) : null}
          <div className="midnights-subcard flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 p-4 text-xs text-slate-700 dark:text-[#D8DCEB]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
            <span>{t.portalHeroes.citizenPrivacyNote}</span>
          </div>
          <UnavailableBanner
            title={t.citizenPortal.feedbackTitle}
            detail={t.citizenPortal.feedbackUnavailable}
          />
        </div>
      ) : null}
    </div>
  );
}
