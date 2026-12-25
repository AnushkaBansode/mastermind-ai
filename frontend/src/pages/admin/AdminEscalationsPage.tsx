import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiError,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { EscalationAlertItem, SlaSweepSummary } from '../../types/grievance';
import { RiskBadge } from '../../components/common/StatusBadges';
import {
  Breadcrumbs,
  DataTable,
  ErrorState,
  FilterDropdown,
  SearchInput,
  type DataTableColumn,
} from '../../components/ui';

export function AdminEscalationsPage() {
  const { t } = useLanguage();
  const [escalations, setEscalations] = useState<EscalationAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  const [search, setSearch] = useState('');
  const [ackFilter, setAckFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [sweeping, setSweeping] = useState(false);
  const [sweepSummary, setSweepSummary] = useState<SlaSweepSummary | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const dash = await grievanceService.getSupervisorDashboard();
      setEscalations(dash.escalations);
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

  const handleAck = async (escalationId: string) => {
    await grievanceService.acknowledgeEscalation(escalationId);
    setEscalations((prev) =>
      prev.map((e) => (e.escalation_id === escalationId ? { ...e, acknowledged: true } : e))
    );
  };

  const handleSweep = async () => {
    setSweeping(true);
    try {
      const res = await grievanceService.triggerSlaSweep();
      setSweepSummary(res);
      await load();
    } finally {
      setSweeping(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return escalations.filter((e) => {
      if (ackFilter === 'OPEN' && e.acknowledged) return false;
      if (ackFilter === 'ACKED' && !e.acknowledged) return false;
      if (riskFilter && e.risk_band !== riskFilter) return false;
      if (!q) return true;
      return (
        e.public_reference.toLowerCase().includes(q) ||
        e.department_name.toLowerCase().includes(q) ||
        e.recommended_action.toLowerCase().includes(q)
      );
    });
  }, [ackFilter, escalations, riskFilter, search]);

  const columns: DataTableColumn<EscalationAlertItem>[] = [
    {
      key: 'ref',
      header: 'Reference',
      sortValue: (r) => r.public_reference,
      render: (r) => (
        <Link
          to={`/officer/grievance-details/${encodeURIComponent(r.public_reference)}`}
          className="font-mono text-xs font-bold text-indigo-700 hover:underline dark:text-violet-300"
        >
          {r.public_reference}
        </Link>
      ),
    },
    {
      key: 'dept',
      header: 'Department & Action',
      sortValue: (r) => r.department_name,
      render: (r) => (
        <div className="max-w-xs">
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{r.department_name}</p>
          <p className="text-[11px] text-slate-600 dark:text-[#D8DCEB]/80">{r.recommended_action}</p>
        </div>
      ),
    },
    {
      key: 'risk',
      header: 'SLA Risk',
      sortValue: (r) => r.predicted_risk,
      render: (r) => (
        <div className="space-y-1">
          <RiskBadge band={r.risk_band} />
          <p className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
            {Math.round(r.predicted_risk * 100)}%
          </p>
        </div>
      ),
    },
    {
      key: 'remaining',
      header: 'Remaining',
      sortValue: (r) => r.remaining_hours,
      render: (r) => <span className="text-xs font-semibold">{r.remaining_hours}h</span>,
    },
    {
      key: 'ack',
      header: 'Status / Action',
      sortValue: (r) => (r.acknowledged ? 1 : 0),
      render: (r) =>
        r.acknowledged ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t.adminPortal.ackStatusAcked}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void handleAck(r.escalation_id)}
            className="rounded-lg bg-[#0B1026] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026]"
          >
            {t.supervisor.acknowledgeBtn}
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: t.portals.admin.name, to: '/admin/dashboard' },
          { label: t.portals.admin.nav.escalations },
        ]}
      />

      <header className="midnights-hero rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.adminPortal.escalationsTitle}
            </h1>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
              {t.supervisor.pageSubtitle}
            </p>
          </div>
          <button
            type="button"
            disabled={sweeping}
            onClick={() => void handleSweep()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-50 dark:bg-violet-500 dark:text-[#0B1026]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sweeping ? 'animate-spin' : ''}`} />
            {sweeping ? t.supervisor.runningSlaSweep : t.supervisor.runSlaSweepBtn}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SearchInput value={search} onChange={setSearch} className="min-w-[220px] flex-1" />
          <FilterDropdown
            label="Ack Status"
            value={ackFilter}
            options={[
              { value: 'OPEN', label: t.adminPortal.ackStatusOpen },
              { value: 'ACKED', label: t.adminPortal.ackStatusAcked },
            ]}
            onChange={setAckFilter}
            allLabel={t.ui.allStatuses}
          />
          <FilterDropdown
            label="Risk Band"
            value={riskFilter}
            options={[
              { value: 'CRITICAL', label: t.riskBands.CRITICAL },
              { value: 'HIGH', label: t.riskBands.HIGH },
              { value: 'MEDIUM', label: t.riskBands.MEDIUM },
              { value: 'LOW', label: t.riskBands.LOW },
            ]}
            onChange={setRiskFilter}
            allLabel="All Risk Bands"
          />
        </div>
      </header>

      {sweepSummary && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-200"
        >
          Scanned {sweepSummary.scanned_count} · Warnings {sweepSummary.warning_count} · Created{' '}
          {sweepSummary.new_escalations_created} · Overdue {sweepSummary.overdue_count}
        </div>
      )}

      {error ? (
        <ErrorState
          message={error}
          isAuthError={isAuthError}
          onRetry={() => void load()}
          onSignIn={() =>
            window.dispatchEvent(
              new CustomEvent(STAFF_AUTH_REQUIRED_EVENT, { detail: { role: 'SUPERVISOR' } })
            )
          }
        />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(r) => r.escalation_id}
          loading={loading}
          emptyTitle={t.supervisor.escalationsEmpty}
        />
      )}
    </div>
  );
}
