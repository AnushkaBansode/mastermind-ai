import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, History } from 'lucide-react';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { grievanceService } from '../../services/grievanceService';
import type { HumanReviewTask } from '../../types/grievance';
import { HumanReviewLayout } from '../../components/humanReview/HumanReviewLayout';

export function HumanReviewHistoryPage() {
  const preview = useDevPreview();
  const [reviewed, setReviewed] = useState<HumanReviewTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = preview.adapter
        ? await preview.adapter.listHumanReviews()
        : await grievanceService.listHumanReviews();
      setReviewed(rows.filter((r) => r.status !== 'PENDING'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load review history.');
    } finally {
      setLoading(false);
    }
  }, [preview.adapter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <HumanReviewLayout
      title="Review History"
      subtitle="Accountable record of completed human review decisions and documented reasons."
      breadcrumbs={[
        { label: 'Overview', to: `${preview.basePath}/human-review/dashboard` },
        { label: 'Review History' },
      ]}
    >
      {error ? (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : reviewed.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE2E6] bg-white px-6 py-14 text-center">
          <History className="mx-auto h-9 w-9 text-[#9AB0BC]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#556977]">No completed human review decisions yet.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#DCE2E6] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7ECEE] bg-[#F4F8F9] font-semibold uppercase tracking-wider text-[#556977]">
                <tr>
                  <th className="px-4 py-3">Case Ref</th>
                  <th className="px-4 py-3">Decision</th>
                  <th className="px-4 py-3">Reviewer</th>
                  <th className="px-4 py-3">Reviewed At</th>
                  <th className="px-4 py-3">Reason / Notes</th>
                  <th className="px-4 py-3 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F4]">
                {reviewed.map((r) => (
                  <tr key={r.review_id} className="hover:bg-[#F8FAFB]">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono font-bold text-[#0F354D]">
                      {r.public_reference}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-900">
                        {r.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[#334A59]">
                      {r.reviewer_id ?? 'Authorised Reviewer'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-[#556977]">
                      {r.reviewed_at ? new Date(r.reviewed_at).toLocaleString() : '—'}
                    </td>
                    <td className="max-w-[280px] px-4 py-3.5 text-[#334A59]">
                      {r.decision_notes ?? '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <Link
                        to={`${preview.basePath}/human-review/cases/${encodeURIComponent(r.review_id)}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline"
                      >
                        <span>Inspect</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </HumanReviewLayout>
  );
}
