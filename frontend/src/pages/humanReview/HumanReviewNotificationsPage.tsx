import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, RefreshCw } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type { NotificationRecord } from '../../types/grievance';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';

export function HumanReviewNotificationsPage() {
  const preview = useDevPreview();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listNotifications()
        : await grievanceService.listRoleNotifications('HUMAN_REVIEWER', 40);
      setItems(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch reviewer notifications.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <HumanReviewLayout
      title="Notifications"
      subtitle="Privacy-redacted alerts scoped to the HUMAN_REVIEWER role."
      breadcrumbs={[
        { label: 'Overview', to: `${preview.basePath}/human-review/dashboard` },
        { label: 'Notifications' },
      ]}
    >
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-3.5 text-xs font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div key={k} className="h-20 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <Bell className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#556977]">No reviewer notifications available.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li key={n.notification_id} className="rounded-2xl border border-[#DCE2E6] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0F354D]">{n.event_type ?? 'Review Alert'}</span>
                <span className="text-[#647885]">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1.5 text-sm text-[#334A59]">{n.payload_redacted}</p>
            </li>
          ))}
        </ul>
      )}
    </HumanReviewLayout>
  );
}
