import { Clock, ShieldCheck } from 'lucide-react';
import type { StatusTimelineEntry } from '../../types/grievance';
import { StatusChip } from '../common/StatusBadges';
import { EmptyState } from './StateViews';
import { useLanguage } from '../../context/LanguageContext';

export function GrievanceTimeline({
  entries,
  dueAt,
}: {
  entries: StatusTimelineEntry[];
  dueAt?: string | null;
}) {
  const { t } = useLanguage();

  if (entries.length === 0) {
    return <EmptyState title={t.common.noData} />;
  }

  return (
    <div className="space-y-3">
      {dueAt && (
        <div className="midnights-subcard flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-indigo-700 dark:text-violet-200">
            <Clock className="h-3.5 w-3.5" />
            {t.officerPortal.caseSections.slaRisk}
          </span>
          <span className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {new Date(dueAt).toLocaleString()}
          </span>
        </div>
      )}

      <ol className="relative space-y-3 border-l-2 border-indigo-200 pl-4 dark:border-violet-400/30">
        {entries.map((entry, idx) => (
          <li key={`${entry.timestamp}-${idx}`} className="relative">
            <span className="absolute -left-[21px] top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600 dark:border-[#0B1026] dark:bg-violet-400" />
            <div className="midnights-subcard rounded-xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusChip status={entry.status} />
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/90 dark:text-indigo-200">
                    <ShieldCheck className="h-3 w-3" />
                    {entry.actor_type}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-[#D8DCEB]/70">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
              {entry.note && (
                <p className="mt-1.5 text-xs text-slate-700 dark:text-[#D8DCEB]">{entry.note}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
