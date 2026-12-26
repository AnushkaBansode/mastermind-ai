import { AlertOctagon, Clock } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { SlaPrediction } from '../../types/grievance';
import { RiskBadge, SlaStateBadge } from '../common/StatusBadges';

export function SlaRiskCard({ prediction }: { prediction: SlaPrediction }) {
  const { t } = useLanguage();
  const isOverdue = prediction.remaining_hours !== null && prediction.remaining_hours < 0;

  const remainingLabel =
    prediction.remaining_hours === null
      ? '—'
      : prediction.remaining_hours >= 0
        ? `${prediction.remaining_hours.toFixed(1)} ${t.tracking.hoursRemaining}`
        : `${t.tracking.overdueBy} ${Math.abs(prediction.remaining_hours).toFixed(1)} ${t.tracking.hrsSuffix}`;

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            SLA & Pre-Deadline Risk
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlaStateBadge
            remainingHours={prediction.remaining_hours}
            riskBand={prediction.risk_band}
          />
          <RiskBadge band={prediction.risk_band} />
        </div>
      </div>

      {(prediction.escalation_triggered || isOverdue) ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {isOverdue
                ? 'SLA Overdue — Deadline Breached'
                : 'Proactive Pre-Deadline Escalation Active'}
            </p>
            {isOverdue && prediction.escalation_triggered ? (
              <p className="sr-only">Proactive Pre-Deadline Escalation Active</p>
            ) : null}
            <p className="mt-0.5">{prediction.recommended_action}</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
        <div className="midnights-subcard rounded-xl p-3">
          <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">{t.tracking.summaryRemaining}</span>
          <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{remainingLabel}</p>
        </div>
        <div className="midnights-subcard rounded-xl p-3">
          <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">
            Estimated Breach Risk (ML)
          </span>
          <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#A78BFA]">
            {Math.round(prediction.predicted_risk * 100)}%
          </p>
          <p className="mt-0.5 text-[10px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
            {isOverdue ? 'Deadline elapsed — SLA breached' : 'ML estimate only — not a confirmed breach'}
          </p>
        </div>
        <div className="midnights-subcard col-span-2 rounded-xl p-3 sm:col-span-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">Model</span>
            {prediction.model_source ? (
              <span className="rounded border border-[#818CF8]/35 bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#4C1D95] dark:border-[#A78BFA]/30 dark:bg-[#171B3D] dark:text-[#A78BFA]">
                {prediction.model_source === 'trained_ml_model' ? 'Trained ML' : 'Fallback'}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-[#171B3D] dark:text-[#D8DCEB]">
            {prediction.model_version}
          </p>
          {prediction.due_at ? (
            <p className="mt-1 truncate text-[10px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
              SLA Due: {new Date(prediction.due_at).toLocaleString()}
            </p>
          ) : null}
        </div>
      </div>

      {prediction.drivers.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-[#171B3D]/80 dark:text-[#D8DCEB]">
          {prediction.drivers.map((driver) => (
            <li key={driver}>{driver}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
