import { useEffect, useState } from 'react';
import { Bell, RefreshCw } from 'lucide-react';
import { grievanceService } from '../../services/grievanceService';
import type { ActorType, NotificationRecord } from '../../types/grievance';
import { useLanguage } from '../../context/LanguageContext';

export function NotificationCenter({
  authRole,
  inline = false,
}: {
  authRole: ActorType;
  inline?: boolean;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(inline);
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const rows = await grievanceService.listNotifications(15, authRole);
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, authRole]);

  const listMarkup = (
    <div className="space-y-2 max-h-80 overflow-y-auto midnights-scroll pr-1">
      {loading ? (
        <p className="py-4 text-center text-xs text-slate-500 dark:text-[#D8DCEB]/70">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-500 dark:text-[#D8DCEB]/70">
          {t.shell.notificationsEmpty}
        </p>
      ) : (
        items.map((n) => (
          <div
            key={n.notification_id || `${n.grievance_id}-${n.created_at}`}
            className="midnights-subcard rounded-xl p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold text-indigo-700 dark:text-violet-300">
                {n.public_reference || n.grievance_id || 'PORTAL'}
              </span>
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                {t.shell.simulatedTag}
              </span>
            </div>
            <p className="mt-1 text-slate-700 dark:text-[#D8DCEB]">{n.payload_redacted}</p>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-[#D8DCEB]/60">
              <span>{n.event_type ?? n.channel}</span>
              <span>{new Date(n.created_at).toLocaleString()}</span>
            </div>
          </div>
        ))
      )}
    </div>
  );

  if (inline) {
    return (
      <div className="midnights-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
            {t.shell.notifications}
          </h3>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2 py-1 text-[11px] font-medium hover:bg-indigo-50 dark:border-violet-400/25 dark:hover:bg-violet-500/15"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>
        {listMarkup}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t.shell.notifications}
        aria-expanded={open}
        className="relative rounded-xl border border-indigo-200/80 bg-white/80 p-2 text-[#0B1026] transition hover:bg-indigo-50 dark:border-violet-400/25 dark:bg-[#171B3D]/90 dark:text-[#F5F3FF] dark:hover:bg-violet-500/15"
      >
        <Bell className="h-4 w-4" />
        {items.length > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-500 px-1 text-[9px] font-bold text-white">
            {items.length > 9 ? '9+' : items.length}
          </span>
        )}
      </button>

      {open && (
        <div className="midnights-hero absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-3.5 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-indigo-200/70 pb-2 dark:border-violet-400/20">
            <span className="text-xs font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.shell.notifications}
            </span>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded p-1 text-slate-500 hover:bg-indigo-50 dark:text-[#D8DCEB] dark:hover:bg-violet-500/15"
              aria-label={t.common.retry}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
          {listMarkup}
        </div>
      )}
    </div>
  );
}
