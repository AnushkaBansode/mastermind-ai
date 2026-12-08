import { Bot, Shield, User } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { AuditEvent } from '../../types/grievance';

export function AuditTrailTimeline({ events }: { events: AuditEvent[] }) {
  const { t } = useLanguage();

  return (
    <section className="midnights-card rounded-2xl p-5">
      <div className="mb-3 flex items-center gap-2">
        <Shield className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.officer.auditTitle}
        </h3>
      </div>

      {events.length === 0 ? (
        <p className="text-xs text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.common.noData}</p>
      ) : (
        <ol className="space-y-2.5">
          {events.map((evt) => {
            const isAi = evt.actor_type === 'AI_SYSTEM';
            return (
              <li key={evt.event_id} className="midnights-subcard rounded-xl p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                    {isAi ? (
                      <Bot className="h-3.5 w-3.5 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
                    ) : (
                      <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    )}
                    <span>{evt.action}</span>
                    <span className="rounded border border-[#818CF8]/30 bg-[#F5F3FF] px-1.5 py-0.5 font-mono text-[10px] text-[#171B3D] dark:border-[#A78BFA]/25 dark:bg-[#171B3D] dark:text-[#D8DCEB]">
                      {evt.actor_type}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#171B3D]/60 dark:text-[#D8DCEB]/70">
                    {new Date(evt.timestamp).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1.5 text-[#171B3D]/85 dark:text-[#D8DCEB]">{evt.reasoning_summary}</p>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                  {evt.agent_name ? <span>Agent: {evt.agent_name}</span> : null}
                  {evt.model_version ? <span>{t.common.model}: {evt.model_version}</span> : null}
                  {evt.confidence !== null ? (
                    <span>{t.common.confidence}: {Math.round(evt.confidence * 100)}%</span>
                  ) : null}
                  {evt.policy_rule ? <span>{t.common.rule}: {evt.policy_rule}</span> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
