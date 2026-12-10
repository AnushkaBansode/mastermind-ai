import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, EyeOff, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { STAFF_AUTH_CHANGED_EVENT } from '../services/apiClient';
import { grievanceService } from '../services/grievanceService';
import type { HumanReviewTask } from '../types/grievance';
import {
  ConfidenceBadge,
  SensitiveLockBadge,
} from '../components/common/StatusBadges';
import {
  CelestialEmptyState,
  HeadingStarAccent,
  HeroConstellationCorner,
  SectionSparkleDivider,
} from '../components/common/CelestialDecor';

export function ReviewerQueuePage() {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<HumanReviewTask[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadReviews = useCallback(() => {
    grievanceService
      .listHumanReviews()
      .then((loaded) => {
        setErrorMessage(null);
        setTasks(loaded);
      })
      .catch((err) => {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load human review queue.');
      });
  }, []);

  useEffect(() => {
    loadReviews();
    const onAuthChanged = () => loadReviews();
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, [loadReviews]);

  const handleDecision = async (
    reviewId: string,
    decision: 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED'
  ) => {
    setErrorMessage(null);
    const notes = notesById[reviewId] ?? '';
    try {
      const updated = await grievanceService.submitReviewDecision(reviewId, decision, notes);
      setTasks((prev) => prev.map((task) => (task.review_id === reviewId ? updated : task)));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to submit review decision.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="midnights-hero chess-grid-subtle group relative overflow-hidden rounded-2xl p-6">
        <HeroConstellationCorner />
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.reviewer.pageTitle}
            </h1>
            <HeadingStarAccent />
          </div>
          <p className="mt-1 text-sm text-[#171B3D]/80 dark:text-[#D8DCEB]">
            {t.reviewer.pageSubtitle}
          </p>
        </div>
      </section>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {tasks.length === 0 ? (
        <CelestialEmptyState title={t.common.noData} />
      ) : (
        <div className="space-y-4">
          <SectionSparkleDivider />
          {tasks.map((task) => (
            <article key={task.review_id} className="midnights-card rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold text-[#0B1026] dark:text-[#A78BFA]">
                      {task.public_reference}
                    </span>
                    <ConfidenceBadge confidence={task.confidence} />
                    {task.policy.auto_close_blocked ? (
                      <SensitiveLockBadge label={t.reviewer.autoCloseBlockedBadge} />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
                    {task.category_label} · {task.department_name}
                  </p>
                </div>

                <span className="rounded-full border border-[#818CF8]/35 bg-[#F5F3FF] px-3 py-1 text-xs font-semibold text-[#171B3D] dark:border-[#A78BFA]/30 dark:bg-[#0B1026] dark:text-[#D8DCEB]">
                  {task.status}
                </span>
              </div>

              <div className="midnights-subcard mt-4 grid gap-3 rounded-xl p-4 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">
                    {t.reviewer.maskedIdentityLabel}
                  </span>
                  <p className="mt-1 inline-flex items-center gap-1.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                    <EyeOff className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    <span>{task.masked_complainant_label}</span>
                  </p>
                </div>
                <div>
                  <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/75">
                    {t.reviewer.policyTriggersLabel}
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {task.policy.reason_codes.map((code) => (
                      <span
                        key={code}
                        className="rounded border border-rose-300/80 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-900 dark:border-rose-500/45 dark:bg-rose-950/60 dark:text-rose-200"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <p className="mt-3 text-sm text-[#0B1026] dark:text-[#F5F3FF]">{task.ai_summary}</p>
              <p className="mt-1 text-xs text-[#171B3D]/75 dark:text-[#D8DCEB]/80">
                {task.policy.explanation}
              </p>

              <div className="mt-4">
                <label
                  htmlFor={`notes-${task.review_id}`}
                  className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
                >
                  {t.reviewer.decisionNotesLabel}
                </label>
                <textarea
                  id={`notes-${task.review_id}`}
                  rows={2}
                  value={notesById[task.review_id] ?? ''}
                  onChange={(e) =>
                    setNotesById((prev) => ({ ...prev, [task.review_id]: e.target.value }))
                  }
                  placeholder={t.reviewer.decisionNotesPlaceholder}
                  className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs text-[#0B1026] placeholder:text-[#171B3D]/45 focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDecision(task.review_id, 'APPROVED')}
                  className="rounded-lg border border-[#A78BFA]/50 bg-[#171B3D] px-3.5 py-2 text-xs font-semibold text-[#F5F3FF] transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
                >
                  {t.reviewer.approveBtn}
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(task.review_id, 'REASSIGNED')}
                  className="rounded-lg border border-[#818CF8]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#171B3D] hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB]"
                >
                  {t.reviewer.reassignBtn}
                </button>
                <button
                  type="button"
                  onClick={() => handleDecision(task.review_id, 'INFO_REQUESTED')}
                  className="rounded-lg border border-amber-400/60 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/45 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  {t.reviewer.requestInfoBtn}
                </button>

                {task.decision_notes ? (
                  <span className="ml-auto text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {t.reviewer.decisionRecordedPrefix} {task.decision_notes}
                  </span>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
