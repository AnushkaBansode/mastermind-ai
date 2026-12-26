import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useSpeechToText } from '../../hooks/useSpeechToText';
import {
  CATEGORY_NAME_LABELS,
  getLocalizedSubcategory,
  groupCategoryMaster,
  isEmergencyOrSensitiveCategory,
  NANDED_CATEGORY_MASTER,
  type CategoryItem,
} from '../../data/nandedCategories';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { USP_COPY } from '../../i18n/uspCopy';
import {
  validateEvidenceFile,
  type EvidenceAttachment,
} from '../../services/citizenPortalStore';
import { addCitizenTrackedReference } from '../../services/citizenSessionStore';
import { grievanceService } from '../../services/grievanceService';
import type { GrievanceCase } from '../../types/grievance';
import { NandedCategoryIcon } from '../../components/citizen/NandedCategoryIcon';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';
import {
  NandedLocationPicker,
  type LocationValue,
} from '../../components/citizen/NandedLocationPicker';

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;

export function NandedSubmitComplaintPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].submit;
  const usp = USP_COPY[language];

  const [step, setStep] = useState<WizardStep>(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync live backend categories when available (same schema C001-C030)
  const [categoryMaster, setCategoryMaster] = useState<CategoryItem[]>(NANDED_CATEGORY_MASTER);
  useEffect(() => {
    let active = true;
    void grievanceService
      .listCategoriesLive()
      .then((rows) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const normalized: CategoryItem[] = rows.map((r) => ({
          category_id: r.category_id,
          category: r.category,
          subcategory: r.subcategory,
          responsible_department_id: r.responsible_department_id,
          responsible_department: r.responsible_department ?? r.responsible_department_id,
          sla_days: r.sla_days ?? 5,
          sensitive: Boolean(r.sensitive),
          identity_hiding: Boolean(r.identity_hiding),
          default_priority: (['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(
            String(r.default_priority).toUpperCase()
          )
            ? String(r.default_priority).toUpperCase()
            : 'MEDIUM') as CategoryItem['default_priority'],
          auto_resolution_allowed: Boolean(r.auto_resolution_allowed),
        }));
        setCategoryMaster(normalized);
      })
      .catch(() => {
        // Retain exact CSV schema master list when backend API is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const groups = useMemo(() => groupCategoryMaster(categoryMaster), [categoryMaster]);

  // Step 1: Category selection
  const [categoryQuery, setCategoryQuery] = useState('');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] = useState<CategoryItem | null>(null);
  const [notSureCategory, setNotSureCategory] = useState(false);

  // Step 2: Description & Voice
  const [description, setDescription] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);

  // Modular live Speech-to-Text dictation (mr-IN / hi-IN / en-IN)
  const speech = useSpeechToText({
    language,
    onTranscriptChunk: (chunk) => {
      setVoiceTranscript((prev) => (prev ? `${prev} ${chunk}` : chunk));
      setDescription((prev) => (prev ? `${prev} ${chunk}` : chunk));
    },
  });

  // Step 3: Location (strictly validated against authoritative Nanded GeoJSON polygon)
  const [location, setLocation] = useState<LocationValue>({
    area: '',
    wardOrVillage: '',
    landmark: '',
    taluka: '',
    coords: null,
    accuracyMeters: null,
    validationStatus: 'unverified',
    distanceToBoundaryMeters: null,
  });

  // Step 4: Evidence attachments (validated client-side with previews)
  const [attachments, setAttachments] = useState<EvidenceAttachment[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const evidenceInputRef = useRef<HTMLInputElement | null>(null);

  // Step 5: Confirmation
  const [confirmed, setConfirmed] = useState(false);

  // Step 6: Success
  const [createdCase, setCreatedCase] = useState<GrievanceCase | null>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const att of attachments) {
        if (att.previewUrl) URL.revokeObjectURL(att.previewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredGroups = useMemo(() => {
    const q = categoryQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => {
      const nameMatch =
        g.name.en.toLowerCase().includes(q) ||
        g.name.mr.toLowerCase().includes(q) ||
        g.name.hi.toLowerCase().includes(q);
      const subMatch = g.subcategories.some(
        (s) =>
          s.subcategory.toLowerCase().includes(q) ||
          getLocalizedSubcategory(s, 'mr').toLowerCase().includes(q) ||
          getLocalizedSubcategory(s, 'hi').toLowerCase().includes(q)
      );
      return nameMatch || subMatch;
    });
  }, [groups, categoryQuery]);

  const activeGroup = groups.find((g) => g.key === selectedGroupKey) ?? null;

  const handleToggleRecording = async () => {
    setVoiceMessage(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceMessage(copy.step2.voiceUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setAudioBlob(blob);
        setVoiceMessage(copy.step2.voiceRecorded);
        stream.getTracks().forEach((tr) => tr.stop());
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceMessage(copy.step2.voiceUnsupported);
    }
  };

  const handleAudioUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAudioBlob(file);
    setVoiceMessage(`${copy.step2.voiceRecorded} (${file.name})`);
    event.target.value = '';
  };

  const handleEvidenceSelect = (event: ChangeEvent<HTMLInputElement>) => {
    setAttachError(null);
    const files = Array.from(event.target.files ?? []);
    const added: EvidenceAttachment[] = [];
    for (const file of files) {
      const check = validateEvidenceFile(file);
      if (!check.valid || !check.kind) {
        setAttachError(check.error ?? 'Invalid file.');
        continue;
      }
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        kind: check.kind,
        previewUrl:
          check.kind === 'image' || check.kind === 'video' ? URL.createObjectURL(file) : null,
      });
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
    }
    event.target.value = '';
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const goNext = () => {
    setError(null);
    if (step === 1) {
      if (!notSureCategory && !selectedSubcategory) {
        setError(copy.step1.errorRequired);
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      const combinedText = (description.trim() || voiceTranscript.trim());
      if (combinedText.length < 10 && !audioBlob) {
        setError(copy.step2.errorMinLength);
        return;
      }
      setStep(3);
      return;
    }
    if (step === 3) {
      if (location.area.trim().length < 2) {
        setError(copy.step3.errorAreaRequired);
        return;
      }
      if (location.validationStatus === 'outside') {
        setError(usp.location.outsideMessage);
        return;
      }
      if (location.validationStatus !== 'valid') {
        setError(usp.location.requiredToContinue);
        return;
      }
      setStep(4);
      return;
    }
    if (step === 4) {
      setStep(5);
    }
  };

  const handleFinalSubmit = async () => {
    setError(null);
    if (location.validationStatus === 'outside') {
      setError(usp.location.outsideMessage);
      return;
    }
    if (location.validationStatus !== 'valid') {
      setError(usp.location.requiredToContinue);
      return;
    }
    if (!confirmed) {
      setError(copy.step5.errorConfirm);
      return;
    }

    const finalDescription = [
      description.trim() || voiceTranscript.trim(),
      location.landmark.trim() ? `Landmark: ${location.landmark.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const finalLocality = [location.area.trim(), location.wardOrVillage.trim()]
      .filter(Boolean)
      .join(', ');

    setSubmitting(true);
    try {
      const draftRes = audioBlob
        ? await grievanceService.parseVoiceIntake(
            audioBlob,
            voiceTranscript.trim() || description.trim(),
            language
          )
        : await grievanceService.parseTextIntake(finalDescription, language);

      const mergedDraft = {
        ...draftRes.draft,
        category_id: notSureCategory
          ? draftRes.draft.category_id
          : selectedSubcategory?.category_id ?? draftRes.draft.category_id,
        category_label: notSureCategory
          ? draftRes.draft.category_label
          : selectedSubcategory
            ? `${selectedSubcategory.category} — ${selectedSubcategory.subcategory}`
            : draftRes.draft.category_label,
        description: finalDescription || draftRes.draft.description,
        broad_location_locality: finalLocality || draftRes.draft.broad_location_locality,
        broad_location_taluka: location.taluka.trim() || draftRes.draft.broad_location_taluka || 'Nanded',
      };

      const submitted = await grievanceService.confirmAndSubmitDraft(
        draftRes.request_id,
        mergedDraft,
        language,
        true
      );
      addCitizenTrackedReference(user?.sessionId, submitted.public_reference);
      setCreatedCase(submitted);
      setStep(6);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit complaint to backend.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetWizard = () => {
    setStep(1);
    setSelectedGroupKey(null);
    setSelectedSubcategory(null);
    setNotSureCategory(false);
    setDescription('');
    setVoiceTranscript('');
    setAudioBlob(null);
    setVoiceMessage(null);
    setLocation({
      area: '',
      wardOrVillage: '',
      landmark: '',
      taluka: '',
      coords: null,
      accuracyMeters: null,
      validationStatus: 'unverified',
      distanceToBoundaryMeters: null,
    });
    attachments.forEach((a) => {
      if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
    });
    setAttachments([]);
    setConfirmed(false);
    setCreatedCase(null);
    setError(null);
  };

  return (
    <NandedCitizenLayout>
      {/* Header & 6-Step Progress Bar */}
      <div>
        <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
          {copy.pageTitle}
        </h1>
        <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>

        <ol
          aria-label="Complaint submission steps"
          className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6"
        >
          {copy.steps.map((label, idx) => {
            const num = (idx + 1) as WizardStep;
            const done = step > num;
            const active = step === num;
            return (
              <li
                key={label}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  active
                    ? 'border-[#0E7478] bg-[#EAF4F5] text-[#0E7478]'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-[#DDE3E6] bg-white text-[#647885]'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    active
                      ? 'bg-[#0E7478] text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#E7ECEE] text-[#556977]'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" aria-hidden="true" /> : num}
                </span>
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Main Step Card */}
      <div className="hc-card mt-6 rounded-3xl border border-[#DDE3E6] bg-white p-6 shadow-xs sm:p-8">
        {/* STEP 1: CATEGORY & SUBCATEGORY (Exact 19 & 30) */}
        {step === 1 ? (
          <div>
            <h2 className="hc-text text-xl font-bold text-[#0F354D]">{copy.step1.title}</h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step1.subtitle}</p>

            {/* Search */}
            <div className="relative mt-5">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8E9B]"
                aria-hidden="true"
              />
              <label htmlFor="category-search" className="sr-only">
                {copy.step1.searchPlaceholder}
              </label>
              <input
                id="category-search"
                type="search"
                value={categoryQuery}
                onChange={(e) => setCategoryQuery(e.target.value)}
                placeholder={copy.step1.searchPlaceholder}
                className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white py-2.5 pl-10 pr-4 text-sm text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
              />
            </div>

            {/* "I'm not sure" Option */}
            <button
              type="button"
              onClick={() => {
                setNotSureCategory(true);
                setSelectedGroupKey(null);
                setSelectedSubcategory(null);
                setError(null);
              }}
              className={`mt-4 flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
                notSureCategory
                  ? 'border-[#0E7478] bg-[#EAF4F5]'
                  : 'border-[#DDE3E6] bg-[#F8FAFB] hover:border-[#0E7478]/60'
              }`}
            >
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#0E7478]" aria-hidden="true" />
              <div>
                <p className="hc-text text-sm font-bold text-[#0F354D]">{copy.step1.notSureTitle}</p>
                <p className="hc-muted mt-0.5 text-xs text-[#556977]">{copy.step1.notSureSubtitle}</p>
              </div>
            </button>

            {/* 19 Categories Grid */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredGroups.map((group) => {
                const active = selectedGroupKey === group.key && !notSureCategory;
                return (
                  <button
                    key={group.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setNotSureCategory(false);
                      setSelectedGroupKey(group.key);
                      setSelectedSubcategory(
                        group.subcategories.length === 1 ? group.subcategories[0] : null
                      );
                      setError(null);
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#0E7478] bg-[#EAF4F5] text-[#0F354D]'
                        : 'border-[#DDE3E6] bg-white text-[#1A2B36] hover:border-[#0E7478]/60 hover:bg-[#F8FAFB]'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active ? 'bg-[#0E7478] text-white' : 'bg-[#F0F4F6] text-[#0F354D]'
                      }`}
                    >
                      <NandedCategoryIcon iconKey={group.iconKey} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="hc-text text-xs font-bold leading-snug">
                        {group.name[language]}
                      </p>
                      <p className="hc-muted mt-0.5 text-[11px] text-[#647885]">
                        {group.subcategories.length}
                        {group.hasSensitive ? ` · ${copy.step1.sensitiveNote}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Subcategories Panel */}
            {activeGroup && !notSureCategory ? (
              <div className="mt-6 rounded-2xl border border-[#B7DDE0] bg-[#F4F8F9] p-5">
                <h3 className="hc-text text-sm font-bold text-[#0F354D]">
                  {copy.step1.subcategoriesTitle}: {activeGroup.name[language]}
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeGroup.subcategories.map((sub) => {
                    const chosen = selectedSubcategory?.category_id === sub.category_id;
                    return (
                      <button
                        key={sub.category_id}
                        type="button"
                        aria-pressed={chosen}
                        onClick={() => {
                          setSelectedSubcategory(sub);
                          setError(null);
                        }}
                        className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                          chosen
                            ? 'border-[#0E7478] bg-white ring-2 ring-[#0E7478]/25'
                            : 'border-[#CBD6DC] bg-white hover:border-[#0E7478]'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <span className="hc-text text-xs font-bold text-[#0F354D]">
                            {getLocalizedSubcategory(sub, language)}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] font-semibold text-[#647885]">
                            {sub.category_id}
                          </span>
                        </div>
                        <span className="hc-muted mt-1 text-[11px] text-[#556977]">
                          {sub.sla_days}{' '}
                          {language === 'en' && sub.sla_days === 1
                            ? 'day target SLA'
                            : copy.step1.slaSuffix}
                          {sub.sensitive ? ` · ${copy.step1.sensitiveNote}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Special Safety Warning for Sensitive Categories */}
            {isEmergencyOrSensitiveCategory(selectedSubcategory) ? (
              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div>
                  <p className="font-bold">{copy.step1.emergencyWarningTitle}</p>
                  <p className="mt-1 leading-relaxed">{copy.step1.emergencyWarningBody}</p>
                </div>
              </div>
            ) : null}

            <p className="hc-muted mt-5 text-[11px] text-[#647885]">{copy.step1.liveSyncNote}</p>
          </div>
        ) : null}

        {/* STEP 2: DESCRIBE (TEXT + OPTIONAL VOICE) */}
        {step === 2 ? (
          <div>
            <h2 className="hc-text text-xl font-bold text-[#0F354D]">{copy.step2.title}</h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step2.subtitle}</p>

            <div className="mt-5">
              <label
                htmlFor="nanded-desc-input"
                className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]"
              >
                {copy.step2.descriptionLabel}
              </label>
              <textarea
                id="nanded-desc-input"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={copy.step2.descriptionPlaceholder}
                className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-3 text-sm leading-relaxed text-[#1A2B36] placeholder:text-[#8A9AA6] focus:border-[#0E7478] focus:outline-none"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#556977]">{copy.step2.examplesTitle}</span>
                {copy.step2.examples.map((ex) => (
                  <span
                    key={ex}
                    className="rounded-full bg-[#F0F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#334A59]"
                  >
                    {ex}
                  </span>
                ))}
              </div>
            </div>

            {/* Optional Voice Panel — Live Speech-to-Text + Audio Clip Fallback */}
            <div className="hc-surface-alt mt-6 rounded-2xl border border-[#DDE3E6] bg-[#F4F8F9] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="hc-text text-sm font-bold text-[#0F354D]">{copy.step2.voiceTitle}</h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#556977] border border-[#DDE3E6]">
                  {usp.voice.languageHintPrefix} {usp.voice.langNames[language]}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={speech.isListening}
                  onClick={() => (speech.isListening ? speech.stop() : speech.start())}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                    speech.isListening
                      ? 'border-rose-400 bg-rose-50 text-rose-800'
                      : 'border-[#0E7478] bg-[#0E7478] text-white hover:bg-[#0B5D60]'
                  }`}
                >
                  {speech.isListening ? (
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {speech.isListening
                      ? usp.voice.liveDictateStop
                      : usp.voice.liveDictateStart}
                  </span>
                </button>
                <input
                  ref={audioUploadRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => void handleToggleRecording()}
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                    recording
                      ? 'border-rose-400 bg-rose-50 text-rose-800'
                      : 'border-[#0E7478] bg-white text-[#0E7478] hover:bg-[#EAF4F5]'
                  }`}
                >
                  {recording ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
                  <span>{recording ? copy.step2.voiceStop : copy.step2.voiceStart}</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioUploadRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#CBD6DC] bg-white px-4 py-2 text-xs font-semibold text-[#0F354D] hover:bg-[#EEF2F4]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.step2.voiceUpload}</span>
                </button>
              </div>
              {speech.isListening ? (
                <p role="status" className="mt-2.5 text-xs font-semibold text-[#0E7478]">
                  {usp.voice.listeningNow}
                  {speech.interimText ? ` "${speech.interimText}"` : ''}
                </p>
              ) : null}
              {speech.errorKind ? (
                <p role="alert" className="mt-2.5 text-xs font-medium text-amber-800">
                  {speech.errorKind === 'unsupported'
                    ? usp.voice.unsupported
                    : speech.errorKind === 'permission_denied'
                      ? usp.voice.permissionDenied
                      : speech.errorKind === 'no_speech'
                        ? usp.voice.noSpeech
                        : usp.voice.networkError}
                </p>
              ) : null}
              {voiceMessage ? (
                <p className="mt-2.5 text-xs font-medium text-[#0E7478]">{voiceMessage}</p>
              ) : null}
              <p className="hc-muted mt-2 text-[11px] text-[#556977]">{usp.voice.editTip}</p>

              <div className="mt-4">
                <label
                  htmlFor="nanded-voice-transcript"
                  className="hc-text mb-1 block text-xs font-semibold text-[#0F354D]"
                >
                  {copy.step2.transcriptLabel}
                </label>
                <textarea
                  id="nanded-voice-transcript"
                  rows={2}
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder={copy.step2.transcriptPlaceholder}
                  className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-3.5 py-2 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ) : null}

        {/* STEP 3: NANDED LOCATION */}
        {step === 3 ? (
          <div>
            <h2 className="hc-text text-xl font-bold text-[#0F354D]">{copy.step3.title}</h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step3.subtitle}</p>
            <div className="mt-5">
              <NandedLocationPicker
                value={location}
                onChange={(next) => {
                  setLocation(next);
                  if (next.validationStatus === 'valid') {
                    setError(null);
                  }
                }}
              />
            </div>
          </div>
        ) : null}

        {/* STEP 4: EVIDENCE UPLOAD */}
        {step === 4 ? (
          <div>
            <h2 className="hc-text text-xl font-bold text-[#0F354D]">{copy.step4.title}</h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step4.subtitle}</p>

            <div className="mt-5 rounded-2xl border-2 border-dashed border-[#B7DDE0] bg-[#F4F8F9] p-8 text-center">
              <Upload className="mx-auto h-8 w-8 text-[#0E7478]" aria-hidden="true" />
              <p className="hc-text mt-3 text-sm font-bold text-[#0F354D]">{copy.step4.dropzoneTitle}</p>
              <p className="hc-muted mt-1 text-xs text-[#556977]">{copy.step4.dropzoneSubtitle}</p>
              <input
                ref={evidenceInputRef}
                type="file"
                multiple
                accept="image/*,video/*,.pdf,.doc,.docx"
                onChange={handleEvidenceSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => evidenceInputRef.current?.click()}
                className="hc-btn-secondary mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#0E7478] bg-white px-5 py-2 text-xs font-semibold text-[#0E7478] hover:bg-[#EAF4F5]"
              >
                {copy.step4.chooseFilesBtn}
              </button>
            </div>

            {attachError ? (
              <p role="alert" className="mt-3 text-xs font-medium text-rose-700">
                {attachError}
              </p>
            ) : null}

            {attachments.length === 0 ? (
              <p className="hc-muted mt-4 text-xs text-[#647885]">{copy.step4.emptyNote}</p>
            ) : (
              <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center gap-3 rounded-xl border border-[#DDE3E6] bg-white p-3"
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.file.name}
                        className="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F0F4F6] text-[#0F354D]">
                        <FileText className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="hc-text truncate text-xs font-semibold text-[#0F354D]">
                        {att.file.name}
                      </p>
                      <p className="hc-muted text-[11px] text-[#647885]">
                        {(att.file.size / 1024 / 1024).toFixed(2)} MB · {att.kind}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      aria-label={`${copy.step4.removeBtn} ${att.file.name}`}
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-5 rounded-xl border border-[#DDE3E6] bg-[#F8FAFB] p-3 text-xs leading-relaxed text-[#556977]">
              {copy.step4.backendNote}
            </p>
          </div>
        ) : null}

        {/* STEP 5: CITIZEN-FRIENDLY REVIEW (No internal confidence scores exposed) */}
        {step === 5 ? (
          <div>
            <h2 className="hc-text text-xl font-bold text-[#0F354D]">{copy.step5.title}</h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step5.subtitle}</p>

            <div className="mt-5 space-y-3">
              {[
                {
                  label: copy.step5.categoryLabel,
                  editStep: 1 as WizardStep,
                  content: notSureCategory
                    ? copy.step1.notSureTitle
                    : selectedSubcategory
                      ? `${CATEGORY_NAME_LABELS[selectedSubcategory.category]?.[language] ?? selectedSubcategory.category} — ${getLocalizedSubcategory(selectedSubcategory, language)}`
                      : '—',
                },
                {
                  label: copy.step5.descriptionLabel,
                  editStep: 2 as WizardStep,
                  content: [
                    description.trim() || voiceTranscript.trim(),
                    audioBlob ? `(${copy.step5.voiceAttached})` : '',
                  ]
                    .filter(Boolean)
                    .join(' '),
                },
                {
                  label: copy.step5.locationLabel,
                  editStep: 3 as WizardStep,
                  content: [location.area, location.wardOrVillage, location.landmark, location.taluka]
                    .filter((s) => s.trim().length > 0)
                    .join(', '),
                },
                {
                  label: copy.step5.evidenceLabel,
                  editStep: 4 as WizardStep,
                  content:
                    attachments.length > 0
                      ? attachments.map((a) => a.file.name).join(', ')
                      : copy.step5.noEvidence,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 rounded-xl border border-[#DDE3E6] bg-[#F8FAFB] p-4"
                >
                  <div className="min-w-0">
                    <p className="hc-muted text-[11px] font-bold uppercase tracking-wider text-[#556977]">
                      {row.label}
                    </p>
                    <p className="hc-text mt-1 text-sm text-[#0F354D]">{row.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(row.editStep)}
                    className="hc-accent shrink-0 text-xs font-semibold text-[#0E7478] hover:underline"
                  >
                    {copy.step5.editBtn}
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-[#B7DDE0] bg-[#EAF4F5] p-4">
              <p className="hc-text text-xs font-bold text-[#0F354D]">
                {copy.step5.understandingTitle}
              </p>
              <p className="hc-muted mt-1 text-xs leading-relaxed text-[#334A59]">
                {copy.step5.understandingFallback}
              </p>
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[#CBD6DC] bg-white p-4 text-sm text-[#1A2B36]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0E7478]"
              />
              <span>{copy.step5.confirmLabel}</span>
            </label>
          </div>
        ) : null}

        {/* STEP 6: CONFIRMATION (REAL BACKEND REFERENCE ID ONLY) */}
        {step === 6 && createdCase ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#EAF4F5] text-[#0E7478]">
              <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
            </div>
            <h2 className="hc-text mt-4 text-2xl font-extrabold text-[#0F354D]">
              {copy.step6.title}
            </h2>
            <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.step6.subtitle}</p>

            <div className="mx-auto mt-6 max-w-md rounded-2xl border border-[#B7DDE0] bg-[#EAF4F5] p-5">
              <p className="hc-accent text-xs font-bold uppercase tracking-wider text-[#0E7478]">
                {copy.step6.refLabel}
              </p>
              <p className="hc-text mt-1 font-mono text-2xl font-extrabold text-[#0F354D]">
                {createdCase.public_reference}
              </p>
            </div>

            <dl className="mx-auto mt-6 grid max-w-xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
              <div className="rounded-xl border border-[#DDE3E6] p-3.5">
                <dt className="text-[11px] font-semibold text-[#556977]">{copy.step6.submittedAtLabel}</dt>
                <dd className="mt-1 text-xs font-bold text-[#0F354D]">
                  {new Date(createdCase.created_at).toLocaleString()}
                </dd>
              </div>
              <div className="rounded-xl border border-[#DDE3E6] p-3.5">
                <dt className="text-[11px] font-semibold text-[#556977]">{copy.step6.categoryLabel}</dt>
                <dd className="mt-1 text-xs font-bold text-[#0F354D]">{createdCase.category_label}</dd>
              </div>
              <div className="rounded-xl border border-[#DDE3E6] p-3.5">
                <dt className="text-[11px] font-semibold text-[#556977]">{copy.step6.departmentLabel}</dt>
                <dd className="mt-1 text-xs font-bold text-[#0F354D]">{createdCase.department_name}</dd>
              </div>
            </dl>

            <p className="hc-muted mx-auto mt-5 max-w-md text-xs text-[#556977]">
              {copy.step6.privacyReminder}
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                to={`/citizen/track/${encodeURIComponent(createdCase.public_reference)}`}
                className="hc-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0E7478] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#0B5D60]"
              >
                <span>{copy.step6.trackBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/citizen"
                className="hc-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#CBD6DC] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
              >
                {copy.step6.dashboardBtn}
              </Link>
              <button
                type="button"
                onClick={resetWizard}
                className="hc-btn-secondary inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#CBD6DC] bg-white px-5 py-2.5 text-sm font-semibold text-[#556977] hover:bg-[#F1F5F6]"
              >
                {copy.step6.anotherBtn}
              </button>
            </div>
          </div>
        ) : null}

        {/* Wizard Footer Controls */}
        {step < 6 ? (
          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-[#E7ECEE] pt-6 sm:flex-row sm:items-center sm:justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((s) => (s - 1) as WizardStep);
                }}
                className="hc-btn-secondary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD6DC] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F354D] hover:bg-[#F1F5F6]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{copy.backBtn}</span>
              </button>
            ) : (
              <span />
            )}

            {step < 5 ? (
              <button
                type="button"
                onClick={goNext}
                className="hc-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0E7478] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0B5D60]"
              >
                <span>{copy.nextBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleFinalSubmit()}
                className="hc-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0E7478] px-7 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0B5D60] disabled:opacity-60"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>{submitting ? copy.step5.submittingBtn : copy.step5.submitBtn}</span>
              </button>
            )}
          </div>
        ) : null}
      </div>
    </NandedCitizenLayout>
  );
}
