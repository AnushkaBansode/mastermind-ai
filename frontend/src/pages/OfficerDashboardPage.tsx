import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Database, ShieldAlert, UserCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { STAFF_AUTH_CHANGED_EVENT } from '../services/apiClient';
import { grievanceService } from '../services/grievanceService';
import type {
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  HistoricalGrievanceRecord,
} from '../types/grievance';
import {
  ConfidenceBadge,
  RiskBadge,
  SensitiveLockBadge,
  StatusChip,
} from '../components/common/StatusBadges';
import {
  DuplicateClusterCard,
  ExplainabilityPanel,
  PrecedentEvidenceList,
} from '../components/explainability/ExplainabilityWidgets';
import { SlaRiskCard } from '../components/sla/SlaRiskCard';
import { AuditTrailTimeline } from '../components/audit/AuditTrailTimeline';
import {
  CelestialEmptyState,
  HeadingStarAccent,
  HeroConstellationCorner,
  SectionSparkleDivider,
} from '../components/common/CelestialDecor';

type QueueFilter = 'all' | 'high_risk' | 'linked';

const OFFICER_STATUS_OPTIONS: GrievanceStatus[] = [
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_FOR_CITIZEN',
  'HUMAN_REVIEW',
  'RESOLVED',
  'CLOSED',
];

export function OfficerDashboardPage() {
  const { t } = useLanguage();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [historicalCases, setHistoricalCases] = useState<HistoricalGrievanceRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<QueueFilter>('all');

  const [nextStatus, setNextStatus] = useState<GrievanceStatus>('IN_PROGRESS');
  const [nextDepartment, setNextDepartment] = useState<string>('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadOfficerQueue = useCallback(() => {
    Promise.all([
      grievanceService.listGrievances(),
      grievanceService.listDepartments(),
      grievanceService.listHistoricalGrievances(10),
    ])
      .then(([loadedCases, loadedDepts, loadedHistory]) => {
        setErrorMessage(null);
        setCases(loadedCases);
        setDepartments(loadedDepts);
        setHistoricalCases(loadedHistory);
        if (loadedCases[0]) {
          setSelectedId(loadedCases[0].grievance_id);
          setNextStatus(loadedCases[0].status);
          setNextDepartment(loadedCases[0].department_id ?? '');
        }
      })
      .catch((err) => {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load officer queue.');
      });
  }, []);

  useEffect(() => {
    loadOfficerQueue();
    const onAuthChanged = () => loadOfficerQueue();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, [loadOfficerQueue]);

  const filteredCases = cases.filter((c) => {
    if (filter === 'high_risk') {
      return c.sla_prediction.risk_band === 'HIGH' || c.sla_prediction.risk_band === 'CRITICAL';
    }
    if (filter === 'linked') {
      return Boolean(c.root_incident_id);
    }
    return true;
  });

  const selected =
    filteredCases.find((c) => c.grievance_id === selectedId) ?? filteredCases[0] ?? null;

  const handleSelect = (item: GrievanceCase) => {
    setSelectedId(item.grievance_id);
    setNextStatus(item.status);
    setNextDepartment(item.department_id ?? '');
    setActionMessage(null);
  };

  const handleApplyAction = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setErrorMessage(null);
    setActionMessage(null);
    try {
      const updated = await grievanceService.updateGrievanceStatus(
        selected.grievance_id,
        nextStatus,
        nextDepartment || undefined
      );
      setCases((prev) =>
        prev.map((c) => (c.grievance_id === updated.grievance_id ? updated : c))
      );
      setActionMessage(`Updated ${updated.public_reference} -> ${updated.status}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Action rejected by backend policy.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="midnights-hero chess-grid-subtle group relative overflow-hidden rounded-2xl p-6">
        <HeroConstellationCorner />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                {t.officer.pageTitle}
              </h1>
              <HeadingStarAccent />
            </div>
            <p className="mt-1 text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">
              {t.officer.pageSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: t.officer.filterAll },
                { id: 'high_risk', label: t.officer.filterHighRisk },
                { id: 'linked', label: t.officer.filterLinked },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                  filter === btn.id
                    ? 'border-[#A78BFA]/60 bg-[#171B3D] text-[#F5F3FF] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026]'
                    : 'border-[#818CF8]/30 bg-white/80 text-[#171B3D] hover:border-[#A78BFA] dark:border-[#A78BFA]/25 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Queue List */}
        <aside className="space-y-3 lg:col-span-4">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[#171B3D]/70 dark:text-[#A78BFA]">
            {t.officer.queueTitle} ({filteredCases.length})
          </h2>
          {filteredCases.map((item) => {
            const isSelected = selected?.grievance_id === item.grievance_id;
            return (
              <button
                key={item.grievance_id}
                type="button"
                onClick={() => handleSelect(item)}
                className={`w-full rounded-xl border p-4 text-left transition-all duration-150 ${
                  isSelected
                    ? 'border-[#A78BFA] bg-[#171B3D]/5 shadow-sm ring-1 ring-[#A78BFA]/40 dark:border-[#A78BFA] dark:bg-[#23295C]/85'
                    : 'midnights-card hover:border-[#A78BFA]/45'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                    {item.public_reference}
                  </span>
                  <RiskBadge band={item.sla_prediction.risk_band} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#171B3D]/85 dark:text-[#D8DCEB]">
                  {item.ai_summary}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <StatusChip status={item.status} />
                  {item.sensitive ? <SensitiveLockBadge label="Sensitive" /> : null}
                </div>
              </button>
            );
          })}
        </aside>

        {/* Case Detail & Validated Actions */}
        <div className="space-y-5 lg:col-span-8">
          {!selected ? (
            <CelestialEmptyState title={t.officer.selectPrompt} />
          ) : (
            <>
              <section className="midnights-card rounded-2xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-mono text-lg font-bold text-[#0B1026] dark:text-[#A78BFA]">
                      {selected.public_reference}
                    </h2>
                    <p className="mt-1 text-sm text-[#171B3D]/90 dark:text-[#F5F3FF]">
                      {selected.description}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusChip status={selected.status} />
                    <ConfidenceBadge confidence={selected.confidence} />
                  </div>
                </div>

                {selected.sensitive ? (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.officer.sensitiveLockBanner}</span>
                  </div>
                ) : null}

                {/* Officer Action Form */}
                <form onSubmit={handleApplyAction} className="midnights-subcard mt-5 rounded-xl p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1026] dark:text-[#F5F3FF]">
                      {t.officer.actionPanelTitle}
                    </h3>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="officer-dept-select"
                        className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
                      >
                        {t.officer.actionAssignLabel}
                      </label>
                      <select
                        id="officer-dept-select"
                        value={nextDepartment}
                        onChange={(e) => setNextDepartment(e.target.value)}
                        className="w-full rounded-lg border border-[#818CF8]/35 bg-white px-3 py-2 text-xs text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026] dark:text-[#F5F3FF]"
                      >
                        {departments.map((d) => (
                          <option key={d.department_id} value={d.department_id}>
                            {d.department_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="officer-status-select"
                        className="mb-1 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
                      >
                        {t.officer.actionStatusLabel}
                      </label>
                      <select
                        id="officer-status-select"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value as GrievanceStatus)}
                        className="w-full rounded-lg border border-[#818CF8]/35 bg-white px-3 py-2 text-xs text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026] dark:text-[#F5F3FF]"
                      >
                        {OFFICER_STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {t.statuses[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                    {actionMessage ? (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {actionMessage}
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      className="rounded-lg border border-[#A78BFA]/50 bg-[#171B3D] px-4 py-2 text-xs font-semibold text-[#F5F3FF] transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
                    >
                      {t.officer.actionSubmit}
                    </button>
                  </div>
                </form>
              </section>

              <SlaRiskCard prediction={selected.sla_prediction} />
              <SectionSparkleDivider />
              <ExplainabilityPanel data={selected.explainability} />
              <PrecedentEvidenceList precedents={selected.precedents} />
              <SectionSparkleDivider />
              <DuplicateClusterCard
                rootIncidentId={selected.root_incident_id}
                candidates={selected.duplicate_candidates}
              />
              <AuditTrailTimeline events={selected.audit_events} />
            </>
          )}
        </div>
      </div>

      {historicalCases.length > 0 ? (
        <section className="midnights-card rounded-2xl p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                Historical Grievance Dataset Reference (PostgreSQL)
              </h2>
            </div>
            <span className="rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#4C1D95] dark:text-[#A78BFA]">
              Showing {historicalCases.length} records from /api/grievances/history · {departments.length} Departments
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {historicalCases.map((hist) => (
              <div key={hist.grievance_id} className="midnights-subcard rounded-xl p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#0B1026] dark:text-[#A78BFA]">
                    {hist.grievance_id}
                  </span>
                  <span className="rounded border border-[#818CF8]/30 bg-[#F5F3FF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#171B3D] dark:border-[#A78BFA]/25 dark:bg-[#0B1026] dark:text-[#D8DCEB]">
                    {hist.department_id} · {hist.priority}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[#171B3D]/85 dark:text-[#D8DCEB]">
                  {hist.complaint_text}
                </p>
                <p className="mt-1 text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                  {hist.category} ({hist.subcategory}) · {hist.broad_location_taluka}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
