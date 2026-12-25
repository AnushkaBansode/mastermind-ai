import { Paperclip, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Honest attachment control: backend does not expose document/image upload storage yet.
 * Never simulates fake uploads or generates fictional attachment URLs.
 */
export function FileUpload() {
  const { t } = useLanguage();

  return (
    <div className="midnights-subcard rounded-xl border border-dashed border-indigo-300/70 p-4 dark:border-violet-400/25">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700 dark:bg-violet-500/20 dark:text-violet-200">
            <Paperclip className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#0B1026] dark:text-[#F5F3FF]">
              {t.citizenPortal.attachmentTitle}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
              {t.citizenPortal.attachmentUnavailable}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled
          aria-disabled="true"
          title={t.citizenPortal.attachmentSelectHint}
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-indigo-200 bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:border-violet-400/20 dark:bg-[#0B1026]/80 dark:text-[#D8DCEB]/50"
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {t.citizenPortal.attachmentSelectHint}
        </button>
      </div>
    </div>
  );
}
