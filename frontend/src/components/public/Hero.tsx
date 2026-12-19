import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileSearch,
  LogIn,
  PenLine,
  Search,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';

export function Hero() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].hero;
  const common = LANDING_COPY[language];

  const previewStages = [
    { label: copy.previewStageSubmitted, icon: FileSearch, active: true },
    { label: copy.previewStageAi, icon: Cpu, active: true },
    { label: copy.previewStageReview, icon: UserCheck, active: true },
    { label: copy.previewStageAction, icon: ClipboardList, active: false },
    { label: copy.previewStageResolved, icon: CheckCircle2, active: false },
  ];

  return (
    <section
      id="home"
      className="govtech-hero-grid border-b border-[#D5DCE4] pb-16 pt-10 sm:pb-20 sm:pt-14"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Column: Copy & CTAs */}
        <div className="lg:col-span-6">
          <div className="hc-card inline-flex items-center gap-2 rounded-full border border-[#99D5CC] bg-[#E6F4F1] px-3 py-1 text-xs font-semibold text-[#0F766E]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
            <span>{copy.eyebrow}</span>
          </div>

          <h1 className="hc-text mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-[#0B1F3A] sm:text-5xl">
            <span className="block">{copy.titleLine1}</span>
            <span className="hc-accent block text-[#0F766E]">{copy.titleLine2}</span>
            <span className="block">{copy.titleLine3}</span>
          </h1>

          <p className="hc-text mt-4 text-sm font-semibold text-[#0B1F3A] sm:text-base">
            {common.tagline}
          </p>

          <p className="hc-muted mt-2 max-w-xl text-sm leading-relaxed text-[#4A5B70] sm:text-base">
            {common.description}
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              to="/submit"
              className="hc-btn-primary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#0D5F59]"
            >
              <PenLine className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.ctaRegister}</span>
            </Link>

            <Link
              to="/track"
              className="hc-btn-secondary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#0B1F3A]/30 bg-white px-5 py-2.5 text-sm font-semibold text-[#0B1F3A] transition-colors hover:border-[#0B1F3A] hover:bg-[#F1F4F7]"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.ctaTrack}</span>
            </Link>

            <Link
              to="/login"
              className="hc-btn-secondary inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#D5DCE4] bg-white px-5 py-2.5 text-sm font-semibold text-[#162438] transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.ctaLogin}</span>
            </Link>
          </div>
        </div>

        {/* Right Column: Restrained Enterprise Workflow Preview Frame (matches mockup) */}
        <div className="lg:col-span-6">
          <div className="hc-card mx-auto max-w-xl overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-lg">
            {/* Simulated Browser/Monitor Top Bar */}
            <div className="hc-navy-band flex flex-wrap items-center justify-between gap-2 bg-[#0B1F3A] px-4 py-2.5 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/30" />
                </div>
                <span className="text-xs font-semibold text-[#E2E8F0]">
                  {copy.previewTitle}
                </span>
              </div>
              <span className="shrink-0 rounded-full border border-[#5EEAD4]/40 bg-[#0F766E]/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#99F6E4]">
                {copy.previewBadge}
              </span>
            </div>

            <div className="p-5 sm:p-6">
              {/* Workflow Stages Row */}
              <div
                className="grid grid-cols-5 gap-2"
                role="list"
                aria-label={copy.previewTitle}
              >
                {previewStages.map((stage, idx) => {
                  const Icon = stage.icon;
                  return (
                    <div
                      key={stage.label}
                      role="listitem"
                      className="flex flex-col items-center text-center"
                    >
                      <div
                        className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 sm:h-11 sm:w-11 ${
                          idx === 4
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : stage.active
                              ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                              : 'border-[#CBD5E1] bg-[#F8FAFC] text-[#4A5B70]'
                        }`}
                      >
                        <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                      </div>
                      <span className="hc-text mt-2 text-[10px] font-semibold leading-tight text-[#162438] sm:text-xs">
                        {stage.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Honest Metadata Cards (No fake live ticket numbers or fake timestamps) */}
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="hc-surface-alt rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="hc-muted text-[10px] font-semibold uppercase tracking-wider text-[#4A5B70]">
                    {copy.previewRefLabel}
                  </p>
                  <p className="hc-text mt-1 text-xs font-bold text-[#0B1F3A]">
                    {copy.previewRefSample}
                  </p>
                </div>

                <div className="hc-surface-alt rounded-lg border border-[#99D5CC] bg-[#E6F4F1] p-3">
                  <p className="hc-accent text-[10px] font-semibold uppercase tracking-wider text-[#0F766E]">
                    {copy.previewStatusLabel}
                  </p>
                  <p className="hc-text mt-1 text-xs font-bold text-[#0B1F3A]">
                    {copy.previewStatusSample}
                  </p>
                </div>

                <div className="hc-surface-alt rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="hc-muted text-[10px] font-semibold uppercase tracking-wider text-[#4A5B70]">
                    {copy.previewModeLabel}
                  </p>
                  <p className="hc-text mt-1 text-xs font-bold text-[#0B1F3A]">
                    {copy.previewModeSample}
                  </p>
                </div>
              </div>

              <p className="hc-muted mt-4 text-center text-[11px] text-[#4A5B70]">
                {copy.previewNote}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
