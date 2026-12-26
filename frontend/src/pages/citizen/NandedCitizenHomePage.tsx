import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  Loader2,
  PlusCircle,
  Timer,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { getCitizenTrackedReferences } from '../../services/citizenSessionStore';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { CitizenStatusPill } from '../../components/citizen/CitizenStatusPill';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';
import { UsefulNandedServices } from '../../components/citizen/UsefulNandedServices';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function NandedCitizenHomePage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].home;

  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    const refs = getCitizenTrackedReferences(user?.sessionId);
    try {
      const results = await Promise.all(
        refs.map((ref) => grievanceService.getGrievanceByReference(ref).catch(() => null))
      );
      const valid = results.filter((c): c is GrievanceCase => c !== null);
      valid.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      setCases(valid);
    } finally {
      setLoading(false);
    }
  }, [user?.sessionId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const totalCount = cases.length;
  const pendingCount = cases.filter((c) => ['DRAFT', 'SUBMITTED', 'TRIAGED'].includes(c.status)).length;
  const inProgressCount = cases.filter((c) => ['ASSIGNED', 'IN_PROGRESS'].includes(c.status)).length;
  const resolvedCount = cases.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length;
  const actionRequiredCount = cases.filter(
    (c) =>
      c.status === 'WAITING_FOR_CITIZEN' ||
      c.status === 'HUMAN_REVIEW' ||
      (c.sla_prediction?.escalation_triggered ?? false)
  ).length;

  const summaryCards = [
    { label: copy.stats.myComplaints, value: totalCount, icon: FileText, tint: 'bg-[#F0F4F6] text-[#0F354D]' },
    { label: copy.stats.pending, value: pendingCount, icon: Timer, tint: 'bg-[#EEF6F7] text-[#0E7478]' },
    { label: copy.stats.inProgress, value: inProgressCount, icon: Clock, tint: 'bg-[#E6F1F8] text-[#155E75]' },
    { label: copy.stats.resolved, value: resolvedCount, icon: CheckCircle2, tint: 'bg-emerald-50 text-emerald-700' },
    { label: copy.stats.actionRequired, value: actionRequiredCount, icon: AlertTriangle, tint: 'bg-amber-50 text-amber-700' },
  ];

  const recentCases = cases.slice(0, 4);

  return (
    <NandedCitizenLayout>
      {/* Welcome Banner with Godavari Riverside Visual */}
      <section className="relative overflow-hidden rounded-3xl border border-[#CBD6DC] bg-[#0F354D] shadow-sm">
        <img
          src="/assets/nanded-godavari-banner.jpg"
          alt="Serene early morning view of the Godavari riverfront in Nanded"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F354D]/92 via-[#0F354D]/78 to-[#0E7478]/55"
        />

        <div className="relative z-10 flex flex-col items-start justify-between gap-6 p-6 sm:p-9 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#CCFBF1] backdrop-blur-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-[#5EEAD4]" aria-hidden="true" />
              {copy.identityBadge}
            </span>
            <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-[2.1rem]">
              {copy.welcomeTitle}
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#E2EEF2] sm:text-base">
              {copy.welcomeSubtitle}
            </p>
            <p className="mt-4 text-[11px] text-[#CBDCE3]">{copy.bannerCaption}</p>
          </div>

          <Link
            to="/citizen/submit"
            className="hc-btn-primary inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0E7478] px-6 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#0B5D60]"
          >
            <PlusCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.primaryCta}</span>
          </Link>
        </div>
      </section>

      {/* Emergency Guidance Strip */}
      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-[#FFFBEB] px-4 py-3 text-xs text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <p className="leading-relaxed">{copy.emergencyBanner}</p>
      </div>

      {/* Summary Cards (Actual Backend Counts Only) */}
      <section aria-label={copy.summaryTitle} className="mt-7">
        <h2 className="hc-text mb-3 text-sm font-bold uppercase tracking-wider text-[#556977]">
          {copy.summaryTitle}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-4 shadow-xs"
              >
                <div className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${card.tint}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <p className="hc-text mt-3 text-2xl font-extrabold text-[#0F354D]">
                  {loading ? '—' : card.value}
                </p>
                <p className="hc-muted mt-0.5 text-xs font-medium text-[#556977]">
                  {card.label}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Content Grid: Recent Complaints + Sidebar (Quick Help + Useful Nanded Services) */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Complaints */}
        <section className="lg:col-span-8" aria-labelledby="recent-heading">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="recent-heading" className="hc-text text-lg font-bold text-[#0F354D]">
              {copy.recentTitle}
            </h2>
            <Link
              to="/citizen/complaints"
              className="hc-accent inline-flex items-center gap-1 text-xs font-semibold text-[#0E7478] hover:underline"
            >
              <span>{copy.viewAll}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="hc-card overflow-hidden rounded-2xl border border-[#DDE3E6] bg-white">
            {loading ? (
              <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-[#556977]">
                <Loader2 className="h-4 w-4 animate-spin text-[#0E7478]" aria-hidden="true" />
                <span>Loading...</span>
              </div>
            ) : recentCases.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <FileText className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
                <h3 className="hc-text mt-3 text-sm font-bold text-[#0F354D]">
                  {copy.emptyTitle}
                </h3>
                <p className="hc-muted mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#556977]">
                  {copy.emptyBody}
                </p>
                <Link
                  to="/citizen/submit"
                  className="hc-btn-primary mt-5 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0E7478] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B5D60]"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.primaryCta}</span>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[#EEF2F4]">
                {recentCases.map((item) => {
                  const lastUpdated =
                    item.status_history.length > 0
                      ? item.status_history[item.status_history.length - 1].timestamp
                      : item.created_at;
                  return (
                    <li key={item.public_reference} className="p-4 transition-colors hover:bg-[#F8FAFB] sm:px-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="hc-accent font-mono text-xs font-bold text-[#0E7478]">
                              {item.public_reference}
                            </span>
                            <CitizenStatusPill status={item.status} />
                          </div>
                          <p className="hc-text mt-1.5 truncate text-sm font-semibold text-[#0F354D]">
                            {item.category_label || item.ai_summary || item.description}
                          </p>
                          <p className="hc-muted mt-0.5 text-xs text-[#647885]">
                            {formatShortDate(item.created_at)} · {formatShortDate(lastUpdated)}
                          </p>
                        </div>
                        <Link
                          to={`/citizen/track/${encodeURIComponent(item.public_reference)}`}
                          className="hc-btn-secondary inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F354D] hover:border-[#0E7478] hover:text-[#0E7478]"
                        >
                          <span>{copy.trackAction}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Right Rail: Quick Help + Useful Nanded Services */}
        <div className="space-y-5 lg:col-span-4">
          <section className="hc-card rounded-2xl border border-[#DDE3E6] bg-white p-5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF4F5] text-[#0E7478]">
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </div>
              <h2 className="hc-text text-sm font-bold text-[#0F354D]">{copy.quickHelpTitle}</h2>
            </div>
            <ul className="mt-3 space-y-1.5">
              {copy.quickHelpItems.map((shortcut) => (
                <li key={shortcut.label}>
                  <Link
                    to={shortcut.to}
                    className="hc-text flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-[#334A59] transition-colors hover:bg-[#EAF4F5] hover:text-[#0E7478]"
                  >
                    <span>{shortcut.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7B8E9B]" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <UsefulNandedServices />
        </div>
      </div>
    </NandedCitizenLayout>
  );
}
