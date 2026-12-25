import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  FolderOpen,
  GitMerge,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_ASSETS, NANDED_TALUKAS } from '../../constants/nandedMedia';
import {
  ApiError,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type {
  GrievanceCase,
  NotificationRecord,
  SlaSweepSummary,
  SupervisorDashboardData,
  SystemReadinessResponse,
} from '../../types/grievance';
import { RiskBadge } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  ChartCard,
  EmptyState,
  ErrorState,
  HorizontalBarChart,
  KPIStatCard,
  LoadingSkeleton,
} from '../../components/ui';

export function AdminDashboardPage() {
  const { t } = useLanguage();
  const [data, setData] = useState<SupervisorDashboardData | null>(null);
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [readiness, setReadiness] = useState<SystemReadinessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [sweeping, setSweeping] = useState(false);
  const [sweepSummary, setSweepSummary] = useState<SlaSweepSummary | null>(null);
  const [sweepError, setSweepError] = useState<string | null>(null);
  const [checkingStrict, setCheckingStrict] = useState(false);
  const [selectedTaluka, setSelectedTaluka] = useState<string>('');

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const [dashboard, grievanceRows, notifRows, readyRes] = await Promise.all([
        grievanceService.getSupervisorDashboard(),
        grievanceService.listGrievances({}, 'SUPERVISOR').catch(() => [] as GrievanceCase[]),
        grievanceService.listNotifications(12, 'SUPERVISOR').catch(() => [] as NotificationRecord[]),
        grievanceService.getReadinessStatus(false).catch(() => null),
      ]);
      setData(dashboard);
      setCases(grievanceRows);
      setNotifications(notifRows);
      setReadiness(readyRes);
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

  const handleAcknowledge = async (escalationId: string) => {
    await grievanceService.acknowledgeEscalation(escalationId);
    setData((prev) =>
      prev
        ? {
            ...prev,
            escalations: prev.escalations.map((item) =>
              item.escalation_id === escalationId ? { ...item, acknowledged: true } : item
            ),
          }
        : prev
    );
  };

  const handleRunSweep = async () => {
    setSweeping(true);
    setSweepError(null);
    try {
      const summary = await grievanceService.triggerSlaSweep();
      setSweepSummary(summary);
      await load();
    } catch (err) {
      setSweepError(err instanceof Error ? err.message : 'Unable to trigger SLA sweep.');
    } finally {
      setSweeping(false);
    }
  };

  const handleStrictReadiness = async () => {
    setCheckingStrict(true);
    try {
      const strictRes = await grievanceService.getReadinessStatus(true);
      setReadiness(strictRes);
    } catch (err) {
      setSweepError(err instanceof Error ? err.message : 'Strict readiness probe failed.');
    } finally {
      setCheckingStrict(false);
    }
  };

  const totals = useMemo(() => {
    if (!data) return { open: 0, atRisk: 0, escalations: 0, humanReview: 0 };
    return {
      open: data.workloads.reduce((acc, w) => acc + w.open_cases, 0),
      atRisk: data.workloads.reduce((acc, w) => acc + w.at_risk_cases, 0),
      escalations: data.escalations.filter((e) => !e.acknowledged).length,
      humanReview: data.workloads.reduce((acc, w) => acc + w.human_review_cases, 0),
    };
  }, [data]);

  const workloadChartData = useMemo(
    () =>
      (data?.workloads ?? [])
        .map((w) => ({
          label: w.department_name,
          value: w.open_cases,
          hint: `${w.at_risk_cases} at risk · ${w.overdue_cases} overdue · ${w.human_review_cases} human review`,
        }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8),
    [data]
  );

  const talukaChartData = useMemo(() => {
    const counts = new Map<string, number>();
    cases.forEach((c) => {
      const key = c.broad_location_taluka || 'Unspecified Taluka';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [cases]);

  const talukaHotspotSummary = useMemo(() => {
    const scoped = selectedTaluka
      ? cases.filter((c) => c.broad_location_taluka.toLowerCase() === selectedTaluka.toLowerCase())
      : cases;
    const localityCounts = new Map<string, number>();
    scoped.forEach((c) => {
      const loc = c.broad_location_locality || 'Unspecified Locality';
      localityCounts.set(loc, (localityCounts.get(loc) ?? 0) + 1);
    });
    return Array.from(localityCounts.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [cases, selectedTaluka]);

  const districtBriefingPoints = useMemo(() => {
    const points: string[] = [];
    const topWorkload = [...(data?.workloads ?? [])].sort((a, b) => b.open_cases - a.open_cases)[0];
    if (topWorkload && topWorkload.open_cases > 0) {
      points.push(
        `${topWorkload.department_name} currently carries the highest open caseload (${topWorkload.open_cases} open, ${topWorkload.at_risk_cases} at SLA risk, ${topWorkload.overdue_cases} overdue).`
      );
    }
    if (talukaChartData[0] && talukaChartData[0].value > 0) {
      points.push(
        `${talukaChartData[0].label} taluka accounts for ${talukaChartData[0].value} of ${cases.length} active district grievances in the current view.`
      );
    }
    if (data && data.incidents.length > 0) {
      points.push(
        `${data.incidents.length} recurring root incident cluster(s) detected across district submissions (e.g. "${data.incidents[0].title}" with ${data.incidents[0].linked_references.length} linked grievances).`
      );
    }
    const unackedEscalations = (data?.escalations ?? []).filter((e) => !e.acknowledged).length;
    if (unackedEscalations > 0) {
      points.push(
        `${unackedEscalations} active pre-deadline SLA escalation alert(s) await Collector / Supervisor acknowledgment.`
      );
    }
    return points;
  }, [cases.length, data, talukaChartData]);

  const badgeTone = (status: string | undefined) => {
    if (status === 'ready') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200';
    if (status === 'degraded' || status === 'in_memory_dev') {
      return 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200';
    }
    return 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200';
  };

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[{ label: t.portals.admin.name }, { label: t.portals.admin.nav.dashboard }]}
      />

      <header className="relative overflow-hidden rounded-3xl border border-amber-400/35 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-lg sm:p-7">
        <img
          src={NANDED_ASSETS.heritageComplex.src}
          alt={NANDED_ASSETS.heritageComplex.alt}
          className="absolute inset-0 h-full w-full object-cover object-center opacity-25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#070B1E]/95 via-[#0B1026]/88 to-[#171B3D]/86"
        />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-200">
              <MapPin className="h-3 w-3" />
              {t.portalHeroes.districtBadge}
            </p>
            <h1 className="text-2xl font-bold text-[#F5F3FF] sm:text-3xl">
              {t.portalHeroes.collectorHeading}
            </h1>
            <p className="max-w-2xl text-sm text-[#D8DCEB]/90">
              {t.portalHeroes.collectorSubtext}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={sweeping}
              onClick={() => void handleRunSweep()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-[#0B1026] hover:bg-amber-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sweeping ? 'animate-spin' : ''}`} />
              {sweeping ? t.supervisor.runningSlaSweep : t.supervisor.runSlaSweepBtn}
            </button>
          </div>
        </div>
      </header>

      {sweepSummary && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-200"
        >
          SLA Sweep complete: scanned {sweepSummary.scanned_count}, warnings{' '}
          {sweepSummary.warning_count}, new escalations {sweepSummary.new_escalations_created}, overdue{' '}
          {sweepSummary.overdue_count}.
        </div>
      )}
      {sweepError && <ErrorState message={sweepError} />}

      {loading ? (
        <LoadingSkeleton variant="cards" />
      ) : error || !data ? (
        <ErrorState
          message={error ?? t.ui.endpointUnavailable}
          isAuthError={isAuthError}
          onRetry={() => void load()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'SUPERVISOR' } })
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KPIStatCard
              label={t.supervisor.kpiOpen}
              value={totals.open}
              tone="lavender"
              icon={<FolderOpen className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.supervisor.kpiAtRisk}
              value={totals.atRisk}
              tone="amber"
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.supervisor.kpiEscalations}
              value={totals.escalations}
              tone="rose"
              icon={<Activity className="h-4 w-4" />}
            />
            <KPIStatCard
              label={t.supervisor.kpiHumanReview}
              value={totals.humanReview}
              tone="sky"
              icon={<ShieldAlert className="h-4 w-4" />}
            />
          </div>

          {/* District Intelligence Briefing (strictly derived from verified backend records) */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                  <Sparkles className="h-4 w-4 text-amber-500 dark:text-amber-300" />
                  {t.adminPortal.briefingTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
                  {t.adminPortal.briefingSubtitle}
                </p>
              </div>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200">
                Derived from Live DB
              </span>
            </div>

            {districtBriefingPoints.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
            ) : (
              <ul className="grid gap-2.5 sm:grid-cols-2 text-xs">
                {districtBriefingPoints.map((point) => (
                  <li key={point} className="midnights-subcard rounded-xl p-3 leading-relaxed">
                    {point}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Nanded District Geographical Intelligence */}
          <section className="midnights-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                  <MapPin className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
                  {t.adminPortal.geoIntelTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
                  {t.adminPortal.geoIntelNote}
                </p>
              </div>
              {selectedTaluka && (
                <button
                  type="button"
                  onClick={() => setSelectedTaluka('')}
                  className="rounded-lg border border-indigo-200 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-violet-400/30 dark:text-violet-300"
                >
                  {t.ui.resetFilters} ({selectedTaluka})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="midnights-subcard flex flex-col items-center justify-center rounded-2xl p-4 lg:col-span-4">
                <img
                  src={NANDED_ASSETS.districtMap.src}
                  alt={NANDED_ASSETS.districtMap.alt}
                  className="max-h-56 w-auto rounded-xl object-contain"
                />
                <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                  {NANDED_ASSETS.districtMap.title}
                </p>
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div className="flex flex-wrap gap-1.5">
                  {NANDED_TALUKAS.map((taluka) => {
                    const count = cases.filter(
                      (c) => c.broad_location_taluka.toLowerCase() === taluka.toLowerCase()
                    ).length;
                    const active = selectedTaluka === taluka;
                    return (
                      <button
                        key={taluka}
                        type="button"
                        onClick={() => setSelectedTaluka(active ? '' : taluka)}
                        className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                          active
                            ? 'border-violet-400 bg-indigo-600 text-white dark:bg-violet-500 dark:text-[#0B1026]'
                            : 'border-indigo-200 bg-white/80 text-[#0B1026] hover:border-indigo-400 dark:border-violet-400/25 dark:bg-[#0B1026]/80 dark:text-[#F5F3FF]'
                        }`}
                      >
                        {taluka} ({count})
                      </button>
                    );
                  })}
                </div>

                <ChartCard
                  title={
                    selectedTaluka
                      ? `Locality Pattern — ${selectedTaluka}`
                      : 'Top Locality Hotspots (All Nanded)'
                  }
                  badge={`${talukaHotspotSummary.reduce((a, b) => a + b.value, 0)} cases`}
                >
                  <HorizontalBarChart data={talukaHotspotSummary} />
                </ChartCard>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ChartCard title={t.supervisor.workloadTitle} badge={`${data.workloads.length} depts`}>
              <HorizontalBarChart data={workloadChartData} />
            </ChartCard>
            <ChartCard title={t.adminPortal.districtMapTitle} badge={`${cases.length} cases`}>
              <HorizontalBarChart data={talukaChartData} />
            </ChartCard>
          </div>

          {/* Proactive Escalations */}
          <section className="midnights-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                {t.supervisor.escalationsTitle}
              </h2>
              <Link
                to="/admin/escalations"
                className="text-xs font-semibold text-indigo-700 hover:underline dark:text-violet-300"
              >
                {t.portals.admin.nav.escalations} →
              </Link>
            </div>

            {data.escalations.length === 0 ? (
              <EmptyState title={t.supervisor.escalationsEmpty} />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {data.escalations.slice(0, 4).map((esc) => (
                  <div key={esc.escalation_id} className="midnights-subcard rounded-xl p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/officer/grievance-details/${encodeURIComponent(esc.public_reference)}`}
                        className="font-mono font-bold text-indigo-700 hover:underline dark:text-violet-300"
                      >
                        {esc.public_reference}
                      </Link>
                      <RiskBadge band={esc.risk_band} />
                    </div>
                    <p className="font-medium text-[#0B1026] dark:text-[#F5F3FF]">{esc.department_name}</p>
                    <p className="text-slate-600 dark:text-[#D8DCEB]/80">{esc.recommended_action}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                        {Math.round(esc.predicted_risk * 100)}% risk · {esc.remaining_hours} hrs remaining
                      </span>
                      {esc.acknowledged ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.supervisor.acknowledgedBadge}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleAcknowledge(esc.escalation_id)}
                          className="rounded-lg bg-[#0B1026] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026]"
                        >
                          {t.supervisor.acknowledgeBtn}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* System Readiness */}
            <section className="midnights-card rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                  <Database className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
                  {t.adminPortal.readinessTitle}
                </h2>
                <button
                  type="button"
                  disabled={checkingStrict}
                  onClick={() => void handleStrictReadiness()}
                  className="rounded-lg border border-indigo-200 px-2.5 py-1 text-[11px] font-semibold hover:bg-indigo-50 dark:border-violet-400/25 dark:hover:bg-violet-500/15"
                >
                  {checkingStrict ? t.common.loading : t.adminPortal.strictReadinessBtn}
                </button>
              </div>

              {readiness && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>PostgreSQL ({readiness.checks.database.dialect ?? 'db'})</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.database.status)}`}>
                      {readiness.checks.database.status}
                    </span>
                  </div>
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>
                      Master Data ({readiness.checks.master_data.categories_count ?? 0}/
                      {readiness.checks.master_data.departments_count ?? 0})
                    </span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.master_data.status)}`}>
                      {readiness.checks.master_data.status}
                    </span>
                  </div>
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>LangGraph Checkpointer</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.checkpointer.status)}`}>
                      {readiness.checks.checkpointer.status}
                    </span>
                  </div>
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>RAG Chroma ({readiness.checks.rag_vector_store.indexed_vectors ?? 0})</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.rag_vector_store.status)}`}>
                      {readiness.checks.rag_vector_store.status}
                    </span>
                  </div>
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>SLA Model ({readiness.checks.sla_model.model_version ?? 'n/a'})</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.sla_model.status)}`}>
                      {readiness.checks.sla_model.status}
                    </span>
                  </div>
                  <div className="midnights-subcard rounded-xl p-3 flex items-center justify-between">
                    <span>SLA Sweep ({readiness.checks.sla_scheduler.runs} runs)</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${badgeTone(readiness.checks.sla_scheduler.enabled ? 'ready' : 'degraded')}`}>
                      {readiness.checks.sla_scheduler.enabled ? 'enabled' : 'disabled'}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Incidents + Notifications */}
            <section className="midnights-card rounded-2xl p-5 space-y-3">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                <GitMerge className="h-4 w-4 text-indigo-600 dark:text-violet-300" />
                {t.supervisor.incidentsTitle}
              </h2>
              {data.incidents.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
              ) : (
                <div className="space-y-2">
                  {data.incidents.slice(0, 4).map((inc) => (
                    <div key={inc.root_incident_id} className="midnights-subcard rounded-xl p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{inc.title}</span>
                        <span className="font-mono text-[10px] text-indigo-700 dark:text-violet-300">
                          {inc.linked_references.length} linked
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                        <span>{inc.locality}</span>
                        {inc.linked_references.map((ref) => (
                          <Link
                            key={ref}
                            to={`/officer/grievance-details/${encodeURIComponent(ref)}`}
                            className="rounded border border-indigo-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 hover:underline dark:border-violet-400/30 dark:bg-[#0B1026] dark:text-violet-300"
                          >
                            {ref}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {notifications.length > 0 && (
                <div className="border-t border-indigo-200/70 pt-3 dark:border-violet-400/20">
                  <p className="mb-2 text-xs font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                    {t.supervisor.notificationsFeedTitle}
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto midnights-scroll">
                    {notifications.slice(0, 4).map((n) => (
                      <div key={n.notification_id} className="midnights-subcard rounded-lg p-2 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold">{n.public_reference || n.grievance_id}</span>
                          {n.event_type && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-800 dark:bg-violet-500/20 dark:text-violet-200">
                              {n.event_type}
                            </span>
                          )}
                        </div>
                        <p>{n.payload_redacted}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
