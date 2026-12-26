import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import { isApproachingSla, isOverdue } from '../../services/adminAnalytics';
import type { EscalationAlert, GrievanceCase, SlaSweepSummary } from '../../types/grievance';
import { AdminLayout } from '../../components/admin/AdminLayout';
import { ConfirmActionDialog } from '../../components/admin/ConfirmActionDialog';

export function AdminEscalationsPage() {
  const preview = useDevPreview();
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [escalations, setEscalations] = useState<EscalationAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [confirmSweep, setConfirmSweep] = useState(false);
  const [sweepResult, setSweepResult] = useState<SlaSweepSummary | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, dash] = preview.adapter
        ? await Promise.all([
            preview.adapter.listGrievances(),
            preview.adapter.getSupervisorDashboard(),
          ])
        : await Promise.all([
            grievanceService.listGrievances('SUPERVISOR'),
            grievanceService.getSupervisorDashboard(),
          ]);
      setCases(rows);
      setEscalations(dash.escalations ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SLA & Escalation Centre.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // STRICTLY separated categories (never confusing predicted risk with actual breach)
  const actualBreaches = useMemo(() => cases.filter(isOverdue), [cases]);
  const approachingDeadlines = useMemo(() => cases.filter(isApproachingSla), [cases]);
  const predictedHighRisk = useMemo(
    () =>
      cases.filter(
        (c) =>
          c.status !== 'RESOLVED' &&
          c.status !== 'CLOSED' &&
          !isOverdue(c) &&
          (c.sla_prediction?.risk_band === 'HIGH' || c.sla_prediction?.risk_band === 'CRITICAL')
      ),
    [cases]
  );

  const handleAcknowledge = async (id: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      if (preview.adapter) await preview.adapter.acknowledgeEscalation(id);
      else await grievanceService.acknowledgeEscalation(id);
      setEscalations((prev) =>
        prev.map((e) => (e.escalation_id === id ? { ...e, acknowledged: true } : e))
      );
      setNotice(`Escalation ${id} acknowledged.`);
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
        `SLA sweep completed: ${summary.scanned_count} scanned, ${summary.new_escalations_created} new escalation(s).`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SLA sweep failed.');
    } finally {
      setSweepBusy(false);
      setConfirmSweep(false);
    }
  };

  return (
    <AdminLayout
      title="SLA & Escalation Centre"
      subtitle="Clearly separates actual deadline breaches, approaching deadlines, and ML-predicted SLA risk."
      breadcrumbs={[
        { label: 'District Overview', to: `${preview.basePath}/admin/dashboard` },
        { label: 'SLA & Escalations' },
      ]}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#556977]">
          Predicted risk never overrides actual deadline status.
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
            onClick={() => setConfirmSweep(true)}
            disabled={sweepBusy}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0C1F2E] px-4 text-xs font-bold text-white hover:bg-[#0F354D] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Run SLA Sweep</span>
          </button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="flex items-start gap-2 rounded-2xl border border-teal-300 bg-teal-50 p-4 text-xs text-teal-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {sweepResult ? (
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DCE2E6] bg-white p-4 text-xs sm:grid-cols-4">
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
            <p className="text-lg font-extrabold text-red-700">{sweepResult.overdue_count}</p>
          </div>
          <div>
            <span className="text-[#647885]">New Escalations</span>
            <p className="text-lg font-extrabold text-[#0D9488]">{sweepResult.new_escalations_created}</p>
          </div>
        </div>
      ) : null}

      {/* 3 Explicitly Separated Buckets */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <BucketCard
          title="Actual Deadline Breach"
          subtitle="Open cases past due_at"
          count={actualBreaches.length}
          tone="red"
          refs={actualBreaches.map((c) => `${c.public_reference} (${c.department_name})`)}
        />
        <BucketCard
          title="Approaching Deadline"
          subtitle="Due within next 24 hours"
          count={approachingDeadlines.length}
          tone="amber"
          refs={approachingDeadlines.map((c) => `${c.public_reference} (${c.department_name})`)}
        />
        <BucketCard
          title="Predicted Risk (Advisory)"
          subtitle="ML model risk flag · not yet breached"
          count={predictedHighRisk.length}
          tone="blue"
          refs={predictedHighRisk.map(
            (c) => `${c.public_reference} (${c.sla_prediction?.risk_band ?? 'HIGH'})`
          )}
        />
      </div>

      {/* Active Escalations List */}
      <section className="rounded-2xl border border-[#DCE2E6] bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <AlertOctagon className="h-4 w-4 text-red-700" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[#0F354D]">
            Active Escalation Alerts ({escalations.length})
          </h2>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-xl bg-[#F1F5F6]" />
        ) : escalations.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#647885]">No active escalations.</p>
        ) : (
          <ul className="space-y-3">
            {escalations.map((esc) => (
              <li key={esc.escalation_id} className="rounded-xl border border-[#E7ECEE] bg-[#F8FAFB] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#0F354D]">
                        {esc.public_reference}
                      </span>
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${esc.risk_band === 'CRITICAL' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                        {esc.risk_band}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#556977]">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {esc.remaining_hours < 0
                          ? `${Math.abs(esc.remaining_hours).toFixed(1)}h breached`
                          : `${esc.remaining_hours.toFixed(1)}h remaining`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#0F354D]">{esc.department_name}</p>
                    <p className="mt-0.5 text-xs text-[#334A59]">{esc.recommended_action}</p>
                  </div>
                  {esc.acknowledged ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === esc.escalation_id}
                      onClick={() => void handleAcknowledge(esc.escalation_id)}
                      className="min-h-[36px] rounded-xl bg-[#0D9488] px-4 text-xs font-bold text-white hover:bg-[#0F766E] disabled:opacity-60"
                    >
                      {busyId === esc.escalation_id ? 'Saving...' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmActionDialog
        open={confirmSweep}
        title="Run SLA Risk Sweep"
        description="Evaluate open grievances against configured SLA deadlines and record any new warning or escalation alerts."
        confirmLabel="Run Sweep"
        busy={sweepBusy}
        onConfirm={() => void handleSweep()}
        onCancel={() => setConfirmSweep(false)}
      />
    </AdminLayout>
  );
}

function BucketCard({
  title,
  subtitle,
  count,
  tone,
  refs,
}: {
  title: string;
  subtitle: string;
  count: number;
  tone: 'red' | 'amber' | 'blue';
  refs: string[];
}) {
  const border =
    tone === 'red' ? 'border-red-300 bg-red-50/50' : tone === 'amber' ? 'border-amber-300 bg-amber-50/50' : 'border-blue-300 bg-blue-50/50';
  const text =
    tone === 'red' ? 'text-red-800' : tone === 'amber' ? 'text-amber-900' : 'text-blue-900';
  return (
    <section className={`rounded-2xl border p-5 ${border}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={`text-sm font-bold ${text}`}>{title}</h3>
        <span className={`text-2xl font-extrabold ${text}`}>{count}</span>
      </div>
      <p className="mt-0.5 text-[11px] text-[#556977]">{subtitle}</p>
      {refs.length === 0 ? (
        <p className="mt-3 text-xs text-[#647885]">None currently.</p>
      ) : (
        <ul className="mt-3 space-y-1 text-xs text-[#1A2B36]">
          {refs.slice(0, 4).map((r) => (
            <li key={r} className="truncate font-mono text-[11px]">
              • {r}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
