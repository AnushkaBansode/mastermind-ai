import { Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';
import type { SupportedLanguage } from '../../types/grievance';

interface LanguageSelectorProps {
  variant?: 'dropdown' | 'buttons';
  idSuffix?: string;
}

export function LanguageSelector({ variant = 'dropdown', idSuffix = 'header' }: LanguageSelectorProps) {
  const { language, setLanguage } = useLanguage();
  const copy = LANDING_COPY[language];

  if (variant === 'buttons') {
    return (
      <div
        className="hc-card rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs"
        role="region"
        aria-labelledby={`lang-card-title-${idSuffix}`}
      >
        <div className="flex items-center gap-2">
          <Globe className="hc-accent h-4 w-4 text-[#0F766E]" aria-hidden="true" />
          <h3
            id={`lang-card-title-${idSuffix}`}
            className="hc-text text-sm font-bold text-[#0B1F3A]"
          >
            {copy.languageCard.title}
          </h3>
        </div>
        <p className="hc-muted mt-1 text-xs leading-relaxed text-[#4A5B70]">
          {copy.languageCard.subtitle}
        </p>
        <div
          className="mt-3.5 grid grid-cols-3 gap-2"
          role="group"
          aria-label={copy.languageCard.selectAria}
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => setLanguage(opt.code)}
                className={`min-h-[40px] rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'hc-btn-primary border-[#0F766E] bg-[#0F766E] text-white'
                    : 'hc-btn-secondary border-[#D5DCE4] bg-[#F8FAFC] text-[#162438] hover:border-[#0F766E] hover:bg-[#E6F4F1]'
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const selectId = `public-language-selector-${idSuffix}`;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2 py-1 text-white transition-colors hover:bg-white/15">
      <Globe className="h-3.5 w-3.5 shrink-0 text-[#5EEAD4]" aria-hidden="true" />
      <label htmlFor={selectId} className="sr-only">
        {copy.languageCard.selectAria}
      </label>
      <select
        id={selectId}
        value={language}
        onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
        className="cursor-pointer bg-transparent pr-1 text-xs font-medium text-white focus:outline-none"
      >
        {LANGUAGE_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code} className="bg-[#0B1F3A] text-white">
            {opt.nativeLabel}
          </option>
        ))}
      </select>
    </div>
  );
}
