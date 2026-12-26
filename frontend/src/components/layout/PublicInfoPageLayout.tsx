import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Globe, Info, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import type { LegalPageDictionary } from '../../i18n/legalInfoEn';
import type { SupportedLanguage } from '../../types/grievance';
import { MastermindBrandLockup } from '../common/BrandLogo';

interface PublicInfoPageLayoutProps {
  icon: ReactNode;
  content: LegalPageDictionary;
}

export function PublicInfoPageLayout({ icon, content }: PublicInfoPageLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const legal = t.legalInfo;

  return (
    <div className="min-h-screen bg-[#F5F3FF] text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      <header className="sticky top-0 z-20 border-b border-indigo-200/80 bg-white/90 backdrop-blur-md dark:border-[#E7C68E]/20 dark:bg-[#050816]/92">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-[#E7C68E]/35 dark:text-[#F3D299] dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{legal.navBackToSignIn}</span>
            </Link>
            <MastermindBrandLockup brandName={t.brand.name} size="xs" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs dark:border-violet-400/30 dark:bg-[#171B3D]">
              <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-violet-300" aria-hidden="true" />
              <label htmlFor="legal-language-select" className="sr-only">
                {t.nav.languageLabel}
              </label>
              <select
                id="legal-language-select"
                aria-label={t.nav.languageLabel}
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs font-semibold text-[#0B1026] focus:outline-none dark:text-[#F5F3FF]"
              >
                <option value="en" className="bg-white text-[#0B1026] dark:bg-[#171B3D] dark:text-[#F5F3FF]">
                  English
                </option>
                <option value="mr" className="bg-white text-[#0B1026] dark:bg-[#171B3D] dark:text-[#F5F3FF]">
                  मराठी
                </option>
                <option value="hi" className="bg-white text-[#0B1026] dark:bg-[#171B3D] dark:text-[#F5F3FF]">
                  हिन्दी
                </option>
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
              className="rounded-xl border border-indigo-200 bg-white p-2 text-[#0B1026] transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-[#F5F3FF] dark:hover:bg-white/10"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-700" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Title & Prototype Scope Notice */}
        <section className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-md sm:p-8 dark:border-[#E7C68E]/30 dark:bg-[#141939]/90">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-[#0B1026] dark:text-[#F3D299]">
              {icon}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-[#F3D299]">
                  {t.portalHeroes.districtBadge}
                </p>
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-[#E7C68E]/30 dark:bg-[#0B1026]/80 dark:text-[#F3D299]">
                  {content.lastUpdated}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {content.pageTitle}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-[#D8DCEB]/90">
                {content.pageSubtitle}
              </p>
            </div>
          </div>

          <div
            role="note"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/40 dark:text-amber-100 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{content.prototypeNotice}</p>
          </div>
        </section>

        {/* Structured Informational Sections */}
        <div className="space-y-4">
          {content.sections.map((section) => (
            <section
              key={section.id}
              aria-labelledby={section.id}
              className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-xs sm:p-6 dark:border-violet-400/25 dark:bg-[#171B3D]/85"
            >
              <h2
                id={section.id}
                className="text-base font-bold text-[#0B1026] sm:text-lg dark:text-[#F3D299]"
              >
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-[#E2E8F0]">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        {/* Cross-Navigation Footer Bar */}
        <nav
          aria-label={legal.quickLinksHeading}
          className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-sm dark:border-[#E7C68E]/25 dark:bg-[#141939]/90"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider text-indigo-700 dark:text-[#F3D299]">
            {legal.quickLinksHeading}
          </h2>
          <div className="mt-3.5 flex flex-wrap gap-2.5">
            <Link
              to="/privacy-policy"
              className="rounded-xl border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {legal.privacyLinkLabel}
            </Link>
            <Link
              to="/terms-of-use"
              className="rounded-xl border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {legal.termsLinkLabel}
            </Link>
            <Link
              to="/accessibility"
              className="rounded-xl border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {legal.accessibilityLinkLabel}
            </Link>
            <Link
              to="/help"
              className="rounded-xl border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {legal.navHelpLink}
            </Link>
            <Link
              to="/grievance-help"
              className="rounded-xl border border-indigo-200 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {legal.navGrievanceHelpLink}
            </Link>
          </div>
        </nav>
      </main>
    </div>
  );
}
