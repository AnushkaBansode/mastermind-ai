import { Contrast, Keyboard, Minus, Plus, RotateCcw, Volume2 } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';

interface AccessibilityControlsProps {
  variant?: 'toolbar' | 'card';
}

const SCALE_LABELS: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: '87.5%',
  md: '100%',
  lg: '112.5%',
  xl: '125%',
};

export function AccessibilityControls({ variant = 'toolbar' }: AccessibilityControlsProps) {
  const {
    fontScale,
    highContrast,
    decreaseFontSize,
    resetFontSize,
    increaseFontSize,
    toggleHighContrast,
    canDecrease,
    canIncrease,
  } = useAccessibility();
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].accessibility;

  if (variant === 'card') {
    return (
      <div
        className="hc-card rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs"
        role="region"
        aria-labelledby="accessibility-tools-heading"
      >
        <div className="flex items-center justify-between gap-2">
          <h3
            id="accessibility-tools-heading"
            className="hc-text text-sm font-bold text-[#0B1F3A]"
          >
            {copy.cardTitle}
          </h3>
          <span className="hc-muted text-[11px] font-medium text-[#4A5B70]">
            {copy.fontSizeStatusPrefix} {SCALE_LABELS[fontScale]}
          </span>
        </div>

        <div className="mt-3.5 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={decreaseFontSize}
              disabled={!canDecrease}
              aria-label={copy.decreaseTextAria}
              className="hc-btn-secondary inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-[#D5DCE4] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#162438] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.decreaseText}</span>
            </button>
            <button
              type="button"
              onClick={resetFontSize}
              aria-label={copy.resetTextAria}
              className="hc-btn-secondary inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-[#D5DCE4] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#162438] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{copy.resetText}</span>
            </button>
            <button
              type="button"
              onClick={increaseFontSize}
              disabled={!canIncrease}
              aria-label={copy.increaseTextAria}
              className="hc-btn-secondary inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-[#D5DCE4] bg-[#F8FAFC] px-2.5 py-2 text-xs font-semibold text-[#162438] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.increaseText}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={toggleHighContrast}
            aria-pressed={highContrast}
            aria-label={highContrast ? copy.highContrastOn : copy.highContrastOff}
            className={`flex min-h-[42px] w-full items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              highContrast
                ? 'hc-btn-primary border-[#0B1F3A] bg-[#0B1F3A] text-white'
                : 'hc-btn-secondary border-[#D5DCE4] bg-[#F8FAFC] text-[#162438] hover:border-[#0F766E] hover:bg-[#E6F4F1]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Contrast className="h-4 w-4 shrink-0" aria-hidden="true" />
              {copy.highContrast}
            </span>
            <span className="text-[11px] uppercase tracking-wider">
              {highContrast ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="hc-surface-alt mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] hc-text">
            <Keyboard className="h-3.5 w-3.5 text-[#0F766E] hc-accent" aria-hidden="true" />
            <Volume2 className="h-3.5 w-3.5 text-[#0F766E] hc-accent" aria-hidden="true" />
            <span>{copy.screenReaderTitle}</span>
          </div>
          <p className="hc-muted mt-1 text-[11px] leading-relaxed text-[#4A5B70]">
            {copy.screenReaderNote}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={copy.toolbarLabel}
    >
      <div className="inline-flex items-center overflow-hidden rounded-md border border-white/20 bg-white/10">
        <button
          type="button"
          onClick={decreaseFontSize}
          disabled={!canDecrease}
          aria-label={copy.decreaseTextAria}
          className="px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-40"
        >
          {copy.decreaseText}
        </button>
        <button
          type="button"
          onClick={resetFontSize}
          aria-label={copy.resetTextAria}
          className="border-x border-white/20 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
        >
          {copy.resetText}
        </button>
        <button
          type="button"
          onClick={increaseFontSize}
          disabled={!canIncrease}
          aria-label={copy.increaseTextAria}
          className="px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-40"
        >
          {copy.increaseText}
        </button>
      </div>

      <button
        type="button"
        onClick={toggleHighContrast}
        aria-pressed={highContrast}
        aria-label={highContrast ? copy.highContrastOn : copy.highContrastOff}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
          highContrast
            ? 'border-[#FACC15] bg-[#FACC15] text-black'
            : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
        }`}
      >
        <Contrast className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">{copy.highContrast}</span>
      </button>
    </div>
  );
}
