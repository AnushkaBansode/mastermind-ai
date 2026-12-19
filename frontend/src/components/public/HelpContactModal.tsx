import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';

interface HelpContactModalProps {
  mode: 'feedback' | 'issue' | null;
  onClose: () => void;
}

export function HelpContactModal({ mode, onClose }: HelpContactModalProps) {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].contact;

  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [validated, setValidated] = useState(false);

  useEffect(() => {
    setError(null);
    setValidated(false);
    setName('');
    setSubject('');
    setMessage('');
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  if (!mode) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setValidated(false);

    if (name.trim().length > 0 && name.trim().length < 2) {
      setError(copy.validationNameRequired);
      return;
    }

    if (message.trim().length < 10) {
      setError(copy.validationMessageMin);
      return;
    }

    // Explicitly do NOT fake a backend submission; only report local validation passed.
    setValidated(true);
  };

  const title = mode === 'feedback' ? copy.feedbackModalTitle : copy.issueModalTitle;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/60 px-4 py-6 backdrop-blur-xs"
    >
      <div className="hc-card relative w-full max-w-lg rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={copy.modalClose}
          className="hc-muted absolute right-4 top-4 rounded-lg p-1.5 text-[#4A5B70] transition-colors hover:bg-[#F1F4F7] hover:text-[#0B1F3A]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <h2 id="help-modal-title" className="hc-text pr-8 text-lg font-bold text-[#0B1F3A]">
          {title}
        </h2>

        <div className="hc-surface-alt mt-3 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="leading-relaxed">{copy.modalHonestyBanner}</p>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {validated ? (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-lg border border-[#99D5CC] bg-[#E6F4F1] p-3 text-xs text-[#0B1F3A]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
            <span>{copy.validatedNotice}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="help-name" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
              {copy.fieldName}
            </label>
            <input
              id="help-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={copy.fieldNamePlaceholder}
              className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="help-subject" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
              {copy.fieldSubject}
            </label>
            <input
              id="help-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={copy.fieldSubjectPlaceholder}
              className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="help-message" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
              {copy.fieldMessage}
            </label>
            <textarea
              id="help-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={copy.fieldMessagePlaceholder}
              className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="hc-btn-secondary min-h-[42px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#162438] hover:bg-[#F1F4F7]"
            >
              {copy.modalClose}
            </button>
            <button
              type="submit"
              className="hc-btn-primary min-h-[42px] rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D5F59]"
            >
              {copy.validateBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
