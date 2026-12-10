import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, AlertOctagon, Bell, Check, GitBranch, Layers, RefreshCw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { STAFF_AUTH_CHANGED_EVENT } from '../services/apiClient';
import { grievanceService } from '../services/grievanceService';
import type { NotificationRecord, SupervisorDashboardData } from '../types/grievance';
import { RiskBadge } from '../components/common/StatusBadges';
import {
  CelestialEmptyState,
  HeadingStarAccent,
  HeroConstellationCorner,
  SectionSparkleDivider,
} from '../components/common/CelestialDecor';

export function SupervisorDashboardPage() {
  const { t } = useLanguage();
  const [data, setData] = useState<SupervisorDashboardData | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [runningSweep, setRunningSweep] = useState(false);
  const [sweepNotice, setSweepNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSupervisorData = useCallback(() => {
    Promise.all([
      grievanceService.getSupervisorDashboard(),
      grievanceService.listNotifications(12).catch(() => []),
    ])
      .then(([loaded, loadedNotifs]) => {
        setErrorMessage(null);
        setData(loaded);
        setNotifications(loadedNotifs);
      })
      .catch((err) => {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load supervisor dashboard.');
      });
  }, []);

  const handleRunSlaSweep = async () => {
    setRunningSweep(true);
    setSweepNotice(null);
    setErrorMessage(null);
    try {
      const summary = await grievanceService.triggerSlaSweep();
      setSweepNotice(
        `SLA Sweep complete: scanned ${summary.scanned_count}, escalations=${summary.escalated_count} (new=${summary.new_escalations_created}), overdue=${summary.overdue_count}.`
      );
      loadSupervisorData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to run SLA sweep.');
    } finally {
      setRunningSweep(false);
    }
  };

  useEffect(() => {
    loadSupervisorData();
    const onAuthChanged = () => loadSupervisorData();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, [loadSupervisorData]);

  const handleAcknowledge = async (escalationId: string) => {
    setErrorMessage(null);
    try {
      await grievanceService.acknowledgeEscalation(escalationId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              escalations: prev.escalations.map((esc) =>
                esc.escalation_id === escalationId ? { ...esc, acknowledged: true } : esc
              ),
            }
          : prev
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to acknowledge escalation.');
    }
  };

  if (errorMessage && !data) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{errorMessage}</span>
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">{t.common.loading}</p>;
  }

  const totalOpen = data.workloads.reduce((acc, w) => acc + w.open_cases, 0);
  const totalAtRisk = data.workloads.reduce((acc, w) => acc + w.at_risk_cases, 0);
  const totalHumanReview = data.workloads.reduce((acc, w) => acc + w.human_review_cases, 0);

  return (
    <div className="space-y-6">
      <section className="midnights-hero chess-grid-subtle group relative overflow-hidden rounded-2xl p-6">
        <HeroConstellationCorner />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.supervisor.pageTitle}
            </h1>
            <HeadingStarAccent />
          </div>
          <p className="mt-1 text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">
            {t.supervisor.pageSubtitle}
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: t.supervisor.kpiOpen, value: totalOpen, accent: 'text-[#0B1026] dark:text-[#F5F3FF]' },
            { label: t.supervisor.kpiAtRisk, value: totalAtRisk, accent: 'text-amber-700 dark:text-amber-300' },
            { label: t.supervisor.kpiEscalations, value: data.escalations.length, accent: 'text-rose-700 dark:text-rose-300' },
            { label: t.supervisor.kpiHumanReview, value: totalHumanReview, accent: 'text-[#4C1D95] dark:text-[#A78BFA]' },
          ].map((kpi) => (
            <div key={kpi.label} className="midnights-subcard rounded-xl p-4">
              <p className="text-xs font-medium text-[#171B3D]/70 dark:text-[#D8DCEB]/75">{kpi.label}</p>
              <p className={`mt-1 text-2xl font-bold ${kpi.accent}`}>{kpi.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Proactive Pre-Deadline Escalations */}
      <section className="midnights-card rounded-2xl p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.supervisor.escalationsTitle}
            </h2>
          </div>
          <button
            type="button"
            disabled={runningSweep}
            onClick={handleRunSlaSweep}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#818CF8]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#171B3D] transition-all hover:border-[#A78BFA] hover:bg-[#F5F3FF] disabled:opacity-60 dark:border-[#A78BFA]/35 dark:bg-[#171B3D] dark:text-[#F5F3FF]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${runningSweep ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{runningSweep ? t.supervisor.runningSlaSweep : t.supervisor.runSlaSweepBtn}</span>
          </button>
        </div>

        {sweepNotice ? (
          <div
            role="status"
            className="mb-3 rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 px-3.5 py-2 text-xs font-medium text-[#171B3D] dark:border-[#A78BFA]/40 dark:bg-[#231C4D]/60 dark:text-[#F5F3FF]"
          >
            {sweepNotice}
          </div>
        ) : null}

        {data.escalations.length === 0 ? (
          <CelestialEmptyState title={t.supervisor.escalationsEmpty} />
        ) : (
          <div className="space-y-3">
            {data.escalations.map((esc) => (
              <div
                key={esc.escalation_id}
                className="rounded-xl border border-rose-400/55 bg-rose-50/75 p-4 dark:border-rose-500/45 dark:bg-rose-950/35"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      to={`/track/${esc.public_reference}`}
                      className="font-mono text-sm font-bold text-[#0B1026] underline-offset-2 hover:underline dark:text-[#F5F3FF]"
                    >
                      {esc.public_reference}
                    </Link>
                    <RiskBadge band={esc.risk_band} />
                    <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      {esc.remaining_hours.toFixed(1)} {t.tracking.hoursRemaining}
                    </span>
                  </div>

                  {esc.acknowledged ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.supervisor.acknowledgedBadge}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAcknowledge(esc.escalation_id)}
                      className="rounded-lg border border-[#A78BFA]/50 bg-[#171B3D] px-3 py-1.5 text-xs font-semibold text-[#F5F3FF] transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
                    >
                      {t.supervisor.acknowledgeBtn}
                    </button>
                  )}
                </div>

                <p className="mt-2 text-xs font-medium text-[#171B3D] dark:text-[#F5F3FF]">
                  {esc.department_name} · {esc.recommended_action}
                </p>
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-[#171B3D]/80 dark:text-[#D8DCEB]">
                  {esc.drivers.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <SectionSparkleDivider />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Department Workload */}
        <section className="midnights-card rounded-2xl p-6">
          <div className="mb-4 flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.supervisor.workloadTitle}
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#818CF8]/20 text-[#171B3D]/65 dark:border-[#A78BFA]/20 dark:text-[#A78BFA]">
                  <th className="py-2 pr-3 font-semibold">Department</th>
                  <th className="py-2 px-2 font-semibold">Open</th>
                  <th className="py-2 px-2 font-semibold">At Risk</th>
                  <th className="py-2 pl-2 font-semibold">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#818CF8]/15 dark:divide-[#A78BFA]/15">
                {data.workloads.map((row) => (
                  <tr key={row.department_id} className="transition-colors hover:bg-[#A78BFA]/5">
                    <td className="py-2.5 pr-3 font-medium text-[#0B1026] dark:text-[#F5F3FF]">
                      {row.department_name}
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-[#171B3D] dark:text-[#D8DCEB]">
                      {row.open_cases}
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-amber-700 dark:text-amber-300">
                      {row.at_risk_cases}
                    </td>
                    <td className="py-2.5 pl-2 font-semibold text-rose-700 dark:text-rose-300">
                      {row.human_review_cases}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recurring Incident Clusters */}
        <section className="midnights-card rounded-2xl p-6">
          <div className="mb-4 flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.supervisor.incidentsTitle}
            </h2>
          </div>

          <div className="space-y-3">
            {data.incidents.map((inc) => (
              <div key={inc.root_incident_id} className="midnights-subcard rounded-xl p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#4C1D95] dark:text-[#A78BFA]">
                    {inc.root_incident_id}
                  </span>
                  <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">{inc.locality}</span>
                </div>
                <p className="mt-1 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {inc.title}
                </p>
                <p className="mt-2 text-[#171B3D]/65 dark:text-[#D8DCEB]/75">
                  {t.supervisor.linkedCountLabel}:
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {inc.linked_references.map((ref) => (
                    <Link
                      key={ref}
                      to={`/track/${ref}`}
                      className="rounded border border-[#818CF8]/35 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#171B3D] transition-colors hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#171B3D] dark:text-[#D8DCEB] dark:hover:text-[#F5F3FF]"
                    >
                      {ref}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Simulated Notifications & Escalation Dispatch Log */}
      <section className="midnights-card rounded-2xl p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.supervisor.notificationsFeedTitle}
            </h2>
          </div>
          <span className="rounded border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4C1D95] dark:text-[#E9D5FF]">
            {t.banners.simulatedChannelNote}
          </span>
        </div>

        {notifications.length === 0 ? (
          <p className="text-xs text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
        ) : (
          <ul className="space-y-2.5">
            {notifications.map((notif) => (
              <li key={notif.notification_id} className="midnights-subcard rounded-xl p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4C1D95] dark:text-[#E9D5FF]">
                      {notif.channel}
                    </span>
                    {notif.event_type ? (
                      <span className="rounded border border-[#818CF8]/35 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#171B3D] dark:border-[#A78BFA]/30 dark:bg-[#171B3D] dark:text-[#D8DCEB]">
                        {notif.event_type}
                      </span>
                    ) : null}
                    {notif.recipient_role ? (
                      <span className="font-mono text-[10px] text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
                        → {notif.recipient_role}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                    {new Date(notif.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1.5 text-[#171B3D]/90 dark:text-[#D8DCEB]">{notif.payload_redacted}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
