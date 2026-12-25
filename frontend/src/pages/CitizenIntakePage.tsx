import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  Mic,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { NANDED_TALUKAS } from '../constants/nandedMedia';
import { ApiError, getActiveIntakeRequestId, setActiveIntakeRequestId } from '../services/apiClient';
import { grievanceService } from '../services/grievanceService';
import type {
  CategoryMasterRecord,
  GrievanceCase,
  IntakeDraftFields,
  IntakeDraftResponse,
  UrgencyLevel,
} from '../types/grievance';
import {
  AiRecommendationTag,
  ConfidenceBadge,
  SensitiveLockBadge,
  StatusChip,
} from '../components/common/StatusBadges';
import { MastermindLogo } from '../components/common/BrandLogo';
import { VoiceCapturePanel } from '../components/intake/VoiceCapturePanel';
import {
  DuplicateClusterCard,
  PrecedentEvidenceList,
} from '../components/explainability/ExplainabilityWidgets';
import {
  HeadingStarAccent,
  HeroConstellationCorner,
  SectionSparkleDivider,
} from '../components/common/CelestialDecor';
import { Breadcrumbs, FileUpload } from '../components/ui';

type IntakeMode = 'text' | 'voice';
type IntakeStage = 'input' | 'review' | 'receipt';

export function CitizenIntakePage() {
  const { language, t } = useLanguage();
  const [stage, setStage] = useState<IntakeStage>('input');
  const [mode, setMode] = useState<IntakeMode>('text');

  const [rawText, setRawText] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [capturedAudio, setCapturedAudio] = useState<Blob | null>(null);

  const [categories, setCategories] = useState<CategoryMasterRecord[]>([]);
  const [draftResponse, setDraftResponse] = useState<IntakeDraftResponse | null>(null);
  const [editableDraft, setEditableDraft] = useState<IntakeDraftFields | null>(null);
  const [explicitlyConfirmed, setExplicitlyConfirmed] = useState(false);
  const [createdCase, setCreatedCase] = useState<GrievanceCase | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isClarifying, setIsClarifying] = useState(false);
  const [clarificationReply, setClarificationReply] = useState('');
  const [landmarkNote, setLandmarkNote] = useState('');
  const [shareGpsConsent, setShareGpsConsent] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    grievanceService
      .listCategories()
      .then(setCategories)
      .catch(() => setCategories([]));

    const activeRequestId = getActiveIntakeRequestId();
    if (activeRequestId) {
      grievanceService
        .getIntakeSession(activeRequestId)
        .then((restored) => {
          if (restored.status === 'SUBMITTED') {
            setActiveIntakeRequestId(null);
            return;
          }
          setDraftResponse(restored);
          setEditableDraft({ ...restored.draft });
          setExplicitlyConfirmed(false);
          setStage('review');
          setSessionNotice(t.intake.sessionRestoredNotice);
        })
        .catch((err) => {
          setActiveIntakeRequestId(null);
          if (err instanceof ApiError && err.status === 410) {
            setErrorMessage(t.intake.sessionExpiredError);
          }
        });
    }
  }, [t.intake.sessionExpiredError, t.intake.sessionRestoredNotice]);

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (mode === 'text' && !rawText.trim()) {
      setErrorMessage(t.intake.validationEmpty);
      return;
    }
    if (mode === 'voice' && !voiceTranscript.trim() && !capturedAudio) {
      setErrorMessage(t.intake.validationEmpty);
      return;
    }

    setIsLoading(true);
    setSessionNotice(null);
    try {
      const response =
        mode === 'text'
          ? await grievanceService.parseTextIntake(rawText, language)
          : await grievanceService.parseVoiceIntake(capturedAudio, voiceTranscript, language);

      if (response.transcript) {
        setVoiceTranscript(response.transcript);
      }
      setDraftResponse(response);
      setEditableDraft({ ...response.draft });
      setClarificationReply('');
      setExplicitlyConfirmed(false);
      setStage('review');
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setActiveIntakeRequestId(null);
        setErrorMessage(t.intake.sessionExpiredError);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to analyze complaint.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleClarifySubmit = async () => {
    if (!draftResponse) return;
    setErrorMessage(null);
    if (!clarificationReply.trim()) {
      setErrorMessage(t.intake.clarifyValidationEmpty);
      return;
    }

    setIsClarifying(true);
    try {
      const updated = await grievanceService.submitClarification(
        draftResponse.request_id,
        clarificationReply.trim()
      );
      setDraftResponse(updated);
      setEditableDraft({ ...updated.draft });
      setClarificationReply('');
      setSessionNotice(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setActiveIntakeRequestId(null);
        setStage('input');
        setErrorMessage(t.intake.sessionExpiredError);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to process clarification.');
      }
    } finally {
      setIsClarifying(false);
    }
  };

  const handleCategoryChange = (categoryId: string) => {
    if (!editableDraft) return;
    const found = categories.find((c) => c.category_id === categoryId);
    setEditableDraft({
      ...editableDraft,
      category_id: categoryId || null,
      category_label: found ? `${found.category} — ${found.subcategory}` : editableDraft.category_label,
    });
  };

  const handleConfirmSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftResponse || !editableDraft) return;
    setErrorMessage(null);

    if (!editableDraft.description.trim()) {
      setErrorMessage(t.intake.validationMissingDescription);
      return;
    }
    if (!editableDraft.broad_location_locality.trim()) {
      setErrorMessage(t.intake.validationMissingLocation);
      return;
    }
    if (!explicitlyConfirmed) {
      setErrorMessage(t.intake.validationConfirmRequired);
      return;
    }

    setIsLoading(true);
    try {
      const cleanedLandmark = landmarkNote.trim();
      const draftToSubmit = cleanedLandmark
        ? {
            ...editableDraft,
            description: `${editableDraft.description.trim()} [Landmark: ${cleanedLandmark}]`,
          }
        : editableDraft;
      const submitted = await grievanceService.confirmAndSubmitDraft(
        draftResponse.request_id,
        draftToSubmit,
        draftResponse.language,
        explicitlyConfirmed
      );
      setCreatedCase(submitted);
      setStage('receipt');
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        setActiveIntakeRequestId(null);
        setStage('input');
        setErrorMessage(t.intake.sessionExpiredError);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Submission failed.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const resetAll = () => {
    setActiveIntakeRequestId(null);
    setStage('input');
    setRawText('');
    setVoiceTranscript('');
    setCapturedAudio(null);
    setLandmarkNote('');
    setShareGpsConsent(false);
    setGpsCoords(null);
    setDraftResponse(null);
    setEditableDraft(null);
    setClarificationReply('');
    setSessionNotice(null);
    setExplicitlyConfirmed(false);
    setCreatedCase(null);
    setErrorMessage(null);
  };

  const stepIndex = stage === 'input' ? 1 : stage === 'review' ? 2 : 3;

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: t.portals.citizen.name, to: '/citizen/dashboard' },
          { label: t.portals.citizen.nav.register },
        ]}
      />
      {/* Midnights Strategic Hero Card */}
      <section className="midnights-hero chess-grid-subtle group relative overflow-hidden rounded-2xl p-6 sm:p-7">
        <HeroConstellationCorner />
        <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="max-w-3xl">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#4C1D95] dark:text-[#A78BFA]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>{t.brand.subtitle}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-[#0B1026] sm:text-3xl dark:text-[#F5F3FF]">
                {t.intake.heroTitle}
              </h1>
              <HeadingStarAccent className="shrink-0" />
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#171B3D]/80 dark:text-[#D8DCEB]">
              {t.intake.heroSubtitle}
            </p>
          </div>
          <MastermindLogo className="hidden h-14 w-14 shrink-0 opacity-95 transition-transform duration-200 group-hover:scale-105 sm:block" />
        </div>

        {/* 3-Step Tactical Progress Indicator */}
        <ol className="mt-6 grid gap-2.5 sm:grid-cols-3" aria-label="Intake progress">
          {[
            { idx: 1, label: t.intake.step1Label },
            { idx: 2, label: t.intake.step2Label },
            { idx: 3, label: t.intake.step3Label },
          ].map((item) => {
            const active = stepIndex === item.idx;
            const done = stepIndex > item.idx;
            return (
              <li
                key={item.idx}
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-all duration-150 ${
                  active
                    ? 'border-[#A78BFA]/65 bg-[#171B3D] text-[#F5F3FF] shadow-xs dark:border-[#A78BFA]/70 dark:bg-[#23295C] dark:text-[#F5F3FF]'
                    : done
                      ? 'border-emerald-400/60 bg-emerald-50 text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/50 dark:text-emerald-200'
                      : 'border-[#818CF8]/25 bg-white/70 text-[#171B3D]/65 dark:border-[#A78BFA]/15 dark:bg-[#0B1026]/70 dark:text-[#D8DCEB]/70'
                }`}
              >
                {item.label}
              </li>
            );
          })}
        </ol>
      </section>

      {sessionNotice ? (
        <div
          role="status"
          className="rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 px-4 py-2.5 text-xs font-medium text-[#171B3D] dark:border-[#A78BFA]/40 dark:bg-[#231C4D]/60 dark:text-[#F5F3FF]"
        >
          {sessionNotice}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-400/70 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <SectionSparkleDivider />

      {/* STAGE 1: TEXT OR VOICE INPUT */}
      {stage === 'input' ? (
        <form onSubmit={handleAnalyze} className="midnights-card rounded-2xl p-6">
          <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Input method">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'text'}
              onClick={() => setMode('text')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                mode === 'text'
                  ? 'border-[#A78BFA]/60 bg-[#171B3D] text-[#F5F3FF] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026]'
                  : 'border-[#818CF8]/30 bg-white/80 text-[#171B3D] hover:border-[#A78BFA] dark:border-[#A78BFA]/25 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]'
              }`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>{t.intake.inputModeText}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'voice'}
              onClick={() => setMode('voice')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                mode === 'voice'
                  ? 'border-[#A78BFA]/60 bg-[#171B3D] text-[#F5F3FF] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026]'
                  : 'border-[#818CF8]/30 bg-white/80 text-[#171B3D] hover:border-[#A78BFA] dark:border-[#A78BFA]/25 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]'
              }`}
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>{t.intake.inputModeVoice}</span>
            </button>
          </div>

          {mode === 'text' ? (
            <div>
              <label
                htmlFor="citizen-complaint-text"
                className="mb-1.5 block text-sm font-semibold text-[#0B1026] dark:text-[#F5F3FF]"
              >
                {t.intake.complaintLabel}
              </label>
              <textarea
                id="citizen-complaint-text"
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={t.intake.complaintPlaceholder}
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-4 py-3 text-sm text-[#0B1026] placeholder:text-[#171B3D]/45 transition-colors focus:border-[#A78BFA] focus:ring-2 focus:ring-[#A78BFA]/20 focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF] dark:placeholder:text-[#D8DCEB]/45"
              />
              <p className="mt-2 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
                {t.intake.sampleHint}
              </p>
            </div>
          ) : (
            <VoiceCapturePanel
              transcript={voiceTranscript}
              onTranscriptChange={setVoiceTranscript}
              onAudioCaptured={(blob) => setCapturedAudio(blob)}
            />
          )}

          <div className="mt-4">
            <FileUpload />
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#A78BFA]/50 bg-[#171B3D] px-5 py-2.5 text-sm font-semibold text-[#F5F3FF] shadow-sm transition-all duration-150 hover:bg-[#23295C] disabled:opacity-60 dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? t.intake.analyzingButton : t.intake.analyzeButton}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* STAGE 2: CLARIFY, EDIT & EXPLICIT CITIZEN CONFIRMATION */}
      {stage === 'review' && draftResponse && editableDraft ? (
        <form onSubmit={handleConfirmSubmit} className="midnights-card space-y-5 rounded-2xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#818CF8]/20 pb-4 dark:border-[#A78BFA]/20">
            <div>
              <h2 className="text-lg font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                {t.intake.draftTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#171B3D]/75 dark:text-[#D8DCEB]/80">
                {t.intake.draftNote}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ConfidenceBadge confidence={draftResponse.confidence} />
              {draftResponse.clarification_required ? (
                <span className="rounded-full border border-amber-400/60 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:border-amber-500/45 dark:bg-amber-950/50 dark:text-amber-200">
                  {t.intake.clarificationPendingBadge}
                </span>
              ) : draftResponse.clarification_complete ? (
                <span className="rounded-full border border-emerald-400/50 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200">
                  {t.intake.clarificationCompleteBadge}
                </span>
              ) : null}
              <AiRecommendationTag />
            </div>
          </div>

          {draftResponse.policy?.human_review_required ? (
            <div
              role="status"
              className="rounded-xl border border-rose-400/55 bg-rose-50/90 p-3.5 text-xs dark:border-rose-500/45 dark:bg-rose-950/45"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-rose-900 dark:text-rose-200">
                  {t.intake.humanReviewNoticeTitle}
                </span>
                {draftResponse.policy.identity_hiding ? (
                  <SensitiveLockBadge label={t.tracking.privacyMaskBadge} />
                ) : null}
              </div>
              <p className="mt-1 text-rose-800 dark:text-rose-200/90">
                {draftResponse.policy.explanation || t.intake.humanReviewNoticeBody}
              </p>
            </div>
          ) : null}

          {draftResponse.simulated_notification ? (
            <div
              role="status"
              className="rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 px-4 py-2.5 text-xs font-medium text-[#171B3D] dark:border-[#A78BFA]/40 dark:bg-[#231C4D]/60 dark:text-[#F5F3FF]"
            >
              {draftResponse.simulated_notification}
            </div>
          ) : null}

          <div className="midnights-subcard grid gap-3 rounded-xl p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.intake.originalTextLabel}</span>
              <p className="mt-0.5 font-medium text-[#0B1026] dark:text-[#F5F3FF]">
                {draftResponse.original_text}
              </p>
            </div>
            <div>
              <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.intake.normalisedTextLabel}</span>
              <p className="mt-0.5 font-medium text-[#0B1026] dark:text-[#F5F3FF]">
                {draftResponse.normalised_text || '—'}
              </p>
            </div>
            <div>
              <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.intake.fieldLanguage}</span>
              <p className="mt-0.5 font-semibold uppercase text-[#0B1026] dark:text-[#F5F3FF]">
                {draftResponse.language}
                {draftResponse.is_code_mixed ? ` · ${t.intake.codeMixedTag}` : ''}
              </p>
            </div>
            <div>
              <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                {t.intake.classificationConfidenceLabel}
              </span>
              <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                {Math.round(
                  (draftResponse.classification?.classification_confidence ?? draftResponse.confidence) * 100
                )}
                %
                {draftResponse.classification?.classification_uncertain ? (
                  <span className="ml-2 font-medium text-amber-700 dark:text-amber-300">
                    ({t.intake.classificationUncertainBadge})
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          {editableDraft.follow_up_questions.length > 0 ? (
            <div
              role="status"
              className="rounded-xl border border-amber-400/60 bg-amber-50 p-4 dark:border-amber-500/45 dark:bg-amber-950/45"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.intake.followUpTitle}</span>
              </div>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                {t.intake.followUpHint}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-medium text-amber-900 dark:text-amber-100">
                {editableDraft.follow_up_questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
              {draftResponse.clarification_required ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    aria-label={t.intake.clarifyPlaceholder}
                    value={clarificationReply}
                    onChange={(e) => setClarificationReply(e.target.value)}
                    placeholder={t.intake.clarifyPlaceholder}
                    className="flex-1 rounded-lg border border-amber-400/60 bg-white px-3 py-2 text-xs text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-amber-500/40 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                  />
                  <button
                    type="button"
                    disabled={isClarifying || isLoading}
                    onClick={handleClarifySubmit}
                    className="rounded-lg border border-amber-500/60 bg-[#171B3D] px-3.5 py-2 text-xs font-semibold text-[#F5F3FF] transition-colors hover:bg-[#23295C] disabled:opacity-60 dark:bg-[#A78BFA] dark:text-[#0B1026]"
                  >
                    {isClarifying ? t.intake.clarifyingButton : t.intake.clarifySubmitButton}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="draft-category"
                className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.intake.fieldCategory}
              </label>
              <select
                id="draft-category"
                value={editableDraft.category_id ?? ''}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              >
                <option value="">{t.intake.unresolvedCategoryOption}</option>
                {categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {cat.category} — {cat.subcategory}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="draft-urgency"
                className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.intake.fieldUrgency}
              </label>
              <select
                id="draft-urgency"
                value={editableDraft.urgency}
                onChange={(e) =>
                  setEditableDraft({
                    ...editableDraft,
                    urgency: e.target.value as UrgencyLevel,
                  })
                }
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              >
                <option value="low">{t.urgency.low}</option>
                <option value="medium">{t.urgency.medium}</option>
                <option value="high">{t.urgency.high}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="draft-taluka"
                className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.intake.fieldTaluka}
              </label>
              <input
                id="draft-taluka"
                type="text"
                list="nanded-talukas-list"
                value={editableDraft.broad_location_taluka}
                onChange={(e) =>
                  setEditableDraft({ ...editableDraft, broad_location_taluka: e.target.value })
                }
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              />
              <datalist id="nanded-talukas-list">
                {NANDED_TALUKAS.map((taluka) => (
                  <option key={taluka} value={taluka} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="draft-locality"
                className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.intake.fieldLocality} *
              </label>
              <input
                id="draft-locality"
                type="text"
                value={editableDraft.broad_location_locality}
                onChange={(e) =>
                  setEditableDraft({ ...editableDraft, broad_location_locality: e.target.value })
                }
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              />
            </div>

            <div>
              <label
                htmlFor="draft-landmark"
                className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
              >
                {t.portalHeroes.landmarkLabel}
              </label>
              <input
                id="draft-landmark"
                type="text"
                value={landmarkNote}
                onChange={(e) => setLandmarkNote(e.target.value)}
                placeholder={t.portalHeroes.landmarkPlaceholder}
                className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
              />
            </div>

            <div className="midnights-subcard rounded-xl p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                  {t.portalHeroes.districtBadge}
                </span>
              </div>
              <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-600 dark:text-[#D8DCEB]/80">
                <input
                  type="checkbox"
                  checked={shareGpsConsent}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setShareGpsConsent(checked);
                    if (!checked) {
                      setGpsCoords(null);
                      return;
                    }
                    if (typeof navigator !== 'undefined' && navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) =>
                          setGpsCoords(
                            `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
                          ),
                        () => setGpsCoords(t.portalHeroes.gpsDeniedNote)
                      );
                    } else {
                      setGpsCoords(t.portalHeroes.gpsDeniedNote);
                    }
                  }}
                  className="mt-0.5 h-3.5 w-3.5 rounded accent-emerald-500"
                />
                <span>{t.portalHeroes.gpsConsentLabel}</span>
              </label>
              {gpsCoords && (
                <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                  {gpsCoords}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="draft-description"
              className="mb-1.5 block text-xs font-semibold text-[#171B3D] dark:text-[#D8DCEB]"
            >
              {t.intake.fieldDescription} *
            </label>
            <textarea
              id="draft-description"
              rows={4}
              value={editableDraft.description}
              onChange={(e) =>
                setEditableDraft({ ...editableDraft, description: e.target.value })
              }
              className="w-full rounded-xl border border-[#818CF8]/35 bg-white px-3.5 py-2.5 text-sm text-[#0B1026] focus:border-[#A78BFA] focus:outline-none dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/90 dark:text-[#F5F3FF]"
            />
          </div>

          <div className="rounded-xl border border-[#A78BFA]/45 bg-[#A78BFA]/10 p-4 dark:border-[#A78BFA]/40 dark:bg-[#231C4D]/65">
            <label className="flex cursor-pointer items-start gap-3 text-sm font-medium text-[#0B1026] dark:text-[#F5F3FF]">
              <input
                type="checkbox"
                checked={explicitlyConfirmed}
                onChange={(e) => setExplicitlyConfirmed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#818CF8] accent-[#818CF8]"
              />
              <span>{t.intake.explicitConfirmCheckbox}</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStage('input')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#818CF8]/35 bg-white px-4 py-2 text-sm font-semibold text-[#171B3D] transition-colors hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{t.intake.backToEdit}</span>
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#A78BFA]/50 bg-[#171B3D] px-5 py-2.5 text-sm font-semibold text-[#F5F3FF] shadow-sm transition-all duration-150 hover:bg-[#23295C] disabled:opacity-60 dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{isLoading ? t.intake.submittingButton : t.intake.confirmSubmitButton}</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* STAGE 3: RECEIPT & MULTI-AGENT TRACE */}
      {stage === 'receipt' && createdCase ? (
        <div className="space-y-5">
          <section className="midnights-card rounded-2xl border-emerald-400/50 p-6 dark:border-emerald-500/40">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <h2 className="text-lg font-bold">{t.intake.receiptTitle}</h2>
                </div>
                <p className="mt-2 text-xs text-[#171B3D]/70 dark:text-[#D8DCEB]/75">
                  {t.intake.receiptReferenceLabel}
                </p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-[#0B1026] dark:text-[#A78BFA]">
                  {createdCase.public_reference}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[#171B3D]/65 dark:text-[#D8DCEB]/70">
                  ID: {createdCase.grievance_id}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <StatusChip status={createdCase.status} />
                {createdCase.identity_hiding ? (
                  <SensitiveLockBadge label={t.tracking.privacyMaskBadge} />
                ) : null}
              </div>
            </div>

            <div className="midnights-subcard mt-4 grid gap-3 rounded-xl p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summaryDepartment}</span>
                <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {createdCase.department_name}
                </p>
              </div>
              <div>
                <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summarySubmitted}</span>
                <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {new Date(createdCase.created_at).toLocaleString()}
                </p>
              </div>
              <div>
                <span className="text-[#171B3D]/65 dark:text-[#D8DCEB]/70">{t.tracking.summaryDeadline}</span>
                <p className="mt-0.5 font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
                  {createdCase.due_at ? new Date(createdCase.due_at).toLocaleString() : '—'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to={`/citizen/track-grievance/${createdCase.public_reference}`}
                className="inline-flex items-center gap-2 rounded-xl border border-[#A78BFA]/50 bg-[#171B3D] px-4 py-2.5 text-sm font-semibold text-[#F5F3FF] transition-all duration-150 hover:bg-[#23295C] dark:bg-gradient-to-r dark:from-[#818CF8] dark:to-[#A78BFA] dark:text-[#0B1026] dark:hover:brightness-110"
              >
                <span>{t.intake.receiptTrackCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-2 rounded-xl border border-[#818CF8]/35 bg-white px-4 py-2.5 text-sm font-semibold text-[#171B3D] hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#0B1026]/85 dark:text-[#D8DCEB]"
              >
                {t.intake.receiptNewCta}
              </button>
            </div>
          </section>

          <SectionSparkleDivider />

          <div className="midnights-subcard flex items-start gap-2.5 rounded-2xl border border-emerald-400/35 p-4 text-xs text-slate-700 dark:text-[#D8DCEB]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
            <span>{t.portalHeroes.citizenPrivacyNote}</span>
          </div>
          {createdCase.precedents.length > 0 ? (
            <PrecedentEvidenceList precedents={createdCase.precedents} />
          ) : null}
          {createdCase.root_incident_id || createdCase.duplicate_candidates.length > 0 ? (
            <DuplicateClusterCard
              rootIncidentId={createdCase.root_incident_id}
              candidates={createdCase.duplicate_candidates}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
