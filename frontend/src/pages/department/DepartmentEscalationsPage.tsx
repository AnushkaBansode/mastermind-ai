import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
} from 'lucide-react';
import { grievanceService } from '../../services/grievanceService';
import { useDevPreview } from '../../dev/DevPreviewContext';
import type { EscalationAlert, SlaSweepSummary } from '../../types/grievance';
import { DepartmentLayout } from '../../components/department/DepartmentLayout';
import { ConfirmActionDialog } from '../../components/admin/ConfirmActionDialog';

export function DepartmentEscalationsPage() {
  const preview = useDevPreview();
  const [escalations, setEscalations] = useState<EscalationAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState<SlaSweepSummary | null>(null);
  const [confirmSweep, setConfirmSweep] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dash = preview.adapter
        ? await preview.adapter.getSupervisorDashboard()
        : await grievanceService.getSupervisorDashboard();
      setEscalations(dash.escalations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch SLA escalations.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAcknowledge = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      if (preview.adapter) {
        await preview.adapter.acknowledgeEscalation(id);
      } else {
        await grievanceService.acknowledgeEscalation(id);
      }
      setEscalations((prev) =>
        prev.map((e) => (e.escalation_id === id ? { ...e, acknowledged: true } : e))
      );
      setNotice(
        `Escalation ${id} acknowledged ${preview.adapter ? 'in demo preview memory' : 'on the backend'}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to acknowledge escalation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSweep = async () => {
    setSweepBusy(true);
    setError(null);
    setNotice(null);
    try {
      const summary = preview.adapter
        ? await preview.adapter.triggerSlaSweep()
        : await grievanceService.triggerSlaSweep();
      setSweepResult(summary);
      setNotice(
        `${preview.adapter ? 'Demo SLA sweep simulated' : 'SLA sweep completed'}: ${summary.scanned_count} scanned, ${summary.new_escalations_created} new escalation(s) created.`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SLA sweep request failed.');
    } finally {
      setSweepBusy(false);
      setConfirmSweep(false);
    }
  };

  return (
    <DepartmentLayout
      title="SLA & Escalation Monitoring"
      subtitle="Active pre-deadline warnings and overdue escalations from the backend SLA service."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#556977]">
          All thresholds and escalation records originate from backend SLA configuration.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            disabled={sweepBusy}
            onClick={() => setConfirmSweep(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F354D] px-4 text-xs font-semibold text-white hover:bg-[#0B2A3E] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run SLA Sweep</span>
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {sweepResult ? (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DDE3E6] bg-white p-4 text-xs sm:grid-cols-4">
          <div>
            <span className="text-[#647885]">Scanned</span>
            <p className="text-lg font-extrabold text-[#0F354D]">{sweepResult.scanned_count}</p>
          </div>
          <div>
            <span className="text-[#647885]">Warnings</span>
            <p className="text-lg font-extrabold text-amber-700">{sweepResult.warning_count}</p>
          </div>
          <div>
            <span className="text-[#647885]">Overdue</span>
            <p className="text-lg font-extrabold text-rose-700">{sweepResult.overdue_count}</p>
          </div>
          <div>
            <span className="text-[#647885]">New Escalations</span>
            <p className="text-lg font-extrabold text-[#0E7478]">{sweepResult.new_escalations_created}</p>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : escalations.length === 0 ? (
        <div className="rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
          <AlertOctagon className="mx-auto h-9 w-9 text-emerald-600" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#556977]">
            No active SLA escalations require attention.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {escalations.map((esc) => (
            <li
              key={esc.escalation_id}
              className="rounded-2xl border border-[#DDE3E6] bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#0E7478]">
                      {esc.public_reference}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        esc.risk_band === 'CRITICAL'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {esc.risk_band}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#556977]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {esc.remaining_hours < 0
                        ? `${Math.abs(esc.remaining_hours).toFixed(1)}h overdue`
                        : `${esc.remaining_hours.toFixed(1)}h remaining`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#0F354D]">{esc.department_name}</p>
                  <p className="mt-1 text-xs text-[#334A59]">{esc.recommended_action}</p>
                  {esc.drivers.length > 0 ? (
                    <p className="mt-1 text-[11px] text-[#647885]">
                      Drivers: {esc.drivers.join(' · ')}
                    </p>
                  ) : null}
                </div>

                <div className="shrink-0">
                  {esc.acknowledged ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === esc.escalation_id}
                      onClick={() => void handleAcknowledge(esc.escalation_id)}
                      className="min-h-[38px] rounded-xl bg-[#0E7478] px-4 text-xs font-bold text-white hover:bg-[#0B5D60] disabled:opacity-60"
                    >
                      {busyId === esc.escalation_id ? 'Saving...' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmActionDialog
        open={confirmSweep}
        title="Run SLA Risk Sweep"
        description="This triggers POST /api/dashboard/sla-risk/sweep on the backend to evaluate open grievances and generate any new SLA warning or escalation records."
        confirmLabel="Run Sweep"
        busy={sweepBusy}
        onConfirm={() => void handleSweep()}
        onCancel={() => setConfirmSweep(false)}
      />
    </DepartmentLayout>
  );
}
