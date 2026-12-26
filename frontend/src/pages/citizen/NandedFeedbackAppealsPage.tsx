import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import {
  validateEvidenceFile,
  type EvidenceAttachment,
} from '../../services/citizenPortalStore';
import { getCitizenTrackedReferences } from '../../services/citizenSessionStore';
import { NandedCitizenLayout } from '../../components/citizen/NandedCitizenLayout';

export function NandedFeedbackAppealsPage() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language].feedback;

  const sessionRefs = getCitizenTrackedReferences(user?.sessionId);
  const [selectedRef, setSelectedRef] = useState(params.get('ref') ?? sessionRefs[0] ?? '');
  const [choice, setChoice] = useState<'yes' | 'no' | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [comments, setComments] = useState('');
  const [attachments, setAttachments] = useState<EvidenceAttachment[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [backendNotice, setBackendNotice] = useState<string | null>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    const files = Array.from(event.target.files ?? []);
    const next: EvidenceAttachment[] = [];
    for (const file of files) {
      const check = validateEvidenceFile(file);
      if (!check.valid || !check.kind) {
        setValidationError(check.error ?? 'Invalid file.');
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        kind: check.kind,
        previewUrl: null,
      });
    }
    if (next.length > 0) setAttachments((prev) => [...prev, ...next]);
    event.target.value = '';
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setValidationError(null);
    setBackendNotice(null);

    if (!selectedRef.trim()) {
      setValidationError(copy.validationRef);
      return;
    }
    if (!choice) {
      setValidationError(copy.validationChoice);
      return;
    }
    if (choice === 'no' && comments.trim().length < 10) {
      setValidationError(copy.validationReason);
      return;
    }

    // Honest backend integration boundary: do NOT fake reopening or feedback persistence
    setBackendNotice(choice === 'yes' ? copy.backendPendingYes : copy.backendPendingNo);
  };

  return (
    <NandedCitizenLayout>
      <div>
        <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0F354D] sm:text-3xl">
          {copy.pageTitle}
        </h1>
        <p className="hc-muted mt-1 text-sm text-[#556977]">{copy.pageSubtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="hc-card mt-6 space-y-6 rounded-3xl border border-[#DDE3E6] bg-white p-6 shadow-xs sm:p-8"
      >
        {/* Reference Selector */}
        <div>
          <label htmlFor="fb-ref" className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]">
            {copy.selectRefLabel}
          </label>
          {sessionRefs.length > 0 ? (
            <select
              id="fb-ref"
              value={selectedRef}
              onChange={(e) => setSelectedRef(e.target.value)}
              className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm font-mono text-[#1A2B36] focus:border-[#0E7478] focus:outline-none sm:max-w-md"
            >
              <option value="">{copy.selectRefPlaceholder}</option>
              {sessionRefs.map((ref) => (
                <option key={ref} value={ref}>
                  {ref}
                </option>
              ))}
            </select>
          ) : (
            <div className="space-y-2">
              <input
                id="fb-ref"
                type="text"
                value={selectedRef}
                onChange={(e) => setSelectedRef(e.target.value)}
                placeholder="GRV-..."
                className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-2.5 text-sm font-mono text-[#1A2B36] focus:border-[#0E7478] focus:outline-none sm:max-w-md"
              />
              <p className="hc-muted text-xs text-[#647885]">{copy.noResolvedHint}</p>
            </div>
          )}
        </div>

        {/* Core Verification Question */}
        <fieldset>
          <legend className="hc-text text-base font-bold text-[#0F354D]">
            {copy.questionTitle}
          </legend>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={choice === 'yes'}
              onClick={() => {
                setChoice('yes');
                setBackendNotice(null);
              }}
              className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-colors ${
                choice === 'yes'
                  ? 'border-[#0E7478] bg-[#EAF4F5] text-[#0E7478]'
                  : 'border-[#DDE3E6] bg-white text-[#1A2B36] hover:border-[#0E7478]/50'
              }`}
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{copy.yesBtn}</span>
            </button>

            <button
              type="button"
              aria-pressed={choice === 'no'}
              onClick={() => {
                setChoice('no');
                setBackendNotice(null);
              }}
              className={`flex min-h-[54px] items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-colors ${
                choice === 'no'
                  ? 'border-amber-500 bg-amber-50 text-amber-900'
                  : 'border-[#DDE3E6] bg-white text-[#1A2B36] hover:border-amber-400'
              }`}
            >
              <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{copy.noBtn}</span>
            </button>
          </div>
        </fieldset>

        {/* Optional Rating */}
        <div>
          <p className="hc-text mb-2 text-xs font-semibold text-[#0F354D]">{copy.ratingLabel}</p>
          <div className="flex items-center gap-1.5" role="group" aria-label={copy.ratingLabel}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`${star} star${star > 1 ? 's' : ''}`}
                aria-pressed={rating >= star}
                onClick={() => setRating(star)}
                className="rounded-lg p-1.5 transition-colors hover:bg-[#F1F5F6]"
              >
                <Star
                  className={`h-6 w-6 ${
                    rating >= star ? 'fill-amber-400 text-amber-500' : 'text-[#CBD6DC]'
                  }`}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>

        {/* Comments / Reason */}
        <div>
          <label htmlFor="fb-comments" className="hc-text mb-1.5 block text-sm font-semibold text-[#0F354D]">
            {copy.commentsLabel}
          </label>
          <textarea
            id="fb-comments"
            rows={4}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder={copy.commentsPlaceholder}
            className="hc-surface w-full rounded-xl border border-[#CBD6DC] bg-white px-4 py-3 text-sm text-[#1A2B36] focus:border-[#0E7478] focus:outline-none"
          />
        </div>

        {/* Optional Evidence */}
        <div>
          <p className="hc-text mb-2 text-xs font-semibold text-[#0F354D]">{copy.evidenceLabel}</p>
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#CBD6DC] bg-[#F8FAFB] px-4 py-2 text-xs font-semibold text-[#0F354D] hover:bg-[#EEF2F4]">
            <Upload className="h-4 w-4 text-[#0E7478]" aria-hidden="true" />
            <span>{copy.evidenceLabel}</span>
            <input type="file" multiple accept="image/*,video/*,.pdf" onChange={handleFileChange} className="hidden" />
          </label>
          {attachments.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {attachments.map((att) => (
                <li
                  key={att.id}
                  className="flex items-center justify-between rounded-lg border border-[#E7ECEE] px-3 py-2 text-xs"
                >
                  <span className="truncate">{att.file.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="text-rose-600"
                    aria-label={`Remove ${att.file.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {validationError ? (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        ) : null}

        {backendNotice ? (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-bold">{copy.backendPendingTitle}</p>
              <p className="mt-1 leading-relaxed">{backendNotice}</p>
            </div>
          </div>
        ) : null}

        <button
          type="submit"
          className="hc-btn-primary inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#0E7478] px-7 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0B5D60]"
        >
          {copy.submitBtn}
        </button>
      </form>
    </NandedCitizenLayout>
  );
}
