import { AlertOctagon, Clock } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { SlaPrediction } from '../../types/grievance';
import { RiskBadge } from '../common/StatusBadges';

export function SlaRiskCard({ prediction }: { prediction: SlaPrediction }) {
  const { t } = useLanguage();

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
        <RiskBadge band={prediction.risk_band} />
      </div>

      {prediction.escalation_triggered ? (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Proactive Pre-Deadline Escalation Active</p>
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
          <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">Breach Probability</span>
          <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#A78BFA]">
            {Math.round(prediction.predicted_risk * 100)}%
          </p>
        </div>
        <div className="midnights-subcard col-span-2 rounded-xl p-3 sm:col-span-1">
          <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">Model</span>
          <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-[#171B3D] dark:text-[#D8DCEB]">
            {prediction.model_version}
          </p>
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
