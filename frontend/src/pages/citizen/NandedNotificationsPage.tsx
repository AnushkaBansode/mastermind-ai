import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, Check, CheckCheck, Info, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import {
  getReadNotificationIds,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/citizenPortalStore';
import { grievanceService } from '../../services/grievanceService';
import type { NotificationRecord } from '../../types/grievance';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';

function formatDt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NandedNotificationsPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].notifications;

  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(() => getReadNotificationIds(user?.sessionId));
  const [loading, setLoading] = useState(true);

  const loadNotifs = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await grievanceService.listCitizenNotifications(50);
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifs();
  }, [loadNotifs]);

  const handleMarkRead = (id: string) => {
    markNotificationRead(user?.sessionId, id);
    setReadIds(getReadNotificationIds(user?.sessionId));
  };

  const handleMarkAllRead = () => {
    markAllNotificationsRead(
      user?.sessionId,
      items.map((n) => n.notification_id)
    );
    setReadIds(getReadNotificationIds(user?.sessionId));
  };

  return (
    <NandedCitizenLayout>
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
            {copy.pageTitle}
          </h1>
          <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {items.length > 0 ? (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="hc-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#0E7478]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#0E7478] hover:bg-[#EAF4F5]"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.markAllRead}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void loadNotifs()}
            className="hc-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.refreshBtn}</span>
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#DDE3E6] bg-white px-4 py-3 text-xs text-[#556977]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0E7478]" aria-hidden="true" />
        <p>{copy.simulatedNote}</p>
      </div>

      <div className="mt-5">
        {loading ? (
          <div role="status" className="hc-card flex items-center justify-center gap-2 rounded-2xl border border-[#DDE3E6] bg-white py-14 text-sm text-[#556977]">
            <Loader2 className="h-5 w-5 animate-spin text-[#0E7478]" aria-hidden="true" />
            <span>Loading...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="hc-card rounded-2xl border border-[#DDE3E6] bg-white px-6 py-14 text-center">
            <Bell className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
            <h2 className="hc-text mt-3 text-base font-bold text-[#0F354D]">{copy.emptyTitle}</h2>
            <p className="hc-muted mx-auto mt-1 max-w-sm text-xs text-[#556977]">{copy.emptyBody}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const isRead = readIds.has(item.notification_id);
              return (
                <li
                  key={item.notification_id}
                  className={`hc-card rounded-2xl border p-5 transition-colors ${
                    isRead
                      ? 'border-[#DDE3E6] bg-white'
                      : 'border-[#0E7478]/50 bg-[#F4FAFB]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isRead
                            ? 'bg-[#EEF2F4] text-[#556977]'
                            : 'bg-[#0E7478] text-white'
                        }`}
                      >
                        {isRead ? copy.readTag : copy.unreadTag}
                      </span>
                      <span className="text-xs font-bold text-[#0F354D]">
                        {item.event_type ?? 'UPDATE'}
                      </span>
                      {item.public_reference ? (
                        <span className="font-mono text-xs font-semibold text-[#0E7478]">
                          {item.public_reference}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-xs text-[#647885]">{formatDt(item.created_at)}</span>
                  </div>

                  <p className="mt-2.5 text-sm leading-relaxed text-[#334A59]">
                    {item.payload_redacted}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    {item.public_reference ? (
                      <Link
                        to={`/citizen/track/${encodeURIComponent(item.public_reference)}`}
                        className="hc-accent inline-flex items-center gap-1 text-xs font-semibold text-[#0E7478] hover:underline"
                      >
                        <span>{copy.openComplaint}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    ) : null}
                    {!isRead ? (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.notification_id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#556977] hover:text-[#0F354D]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{copy.markRead}</span>
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </NandedCitizenLayout>
  );
}
