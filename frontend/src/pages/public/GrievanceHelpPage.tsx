import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileCheck2,
  Globe,
  HelpCircle,
  Info,
  Moon,
  SearchCheck,
  Sun,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import type { SupportedLanguage } from '../../types/grievance';
import { MastermindBrandLockup } from '../../components/common/BrandLogo';

export function GrievanceHelpPage() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const gh = t.grievanceHelp;

  return (
    <div className="min-h-screen bg-[#F5F3FF] text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      {/* Accessible Header Navigation */}
      <header className="sticky top-0 z-20 border-b border-indigo-200/80 bg-white/90 backdrop-blur-md dark:border-violet-400/20 dark:bg-[#070B1E]/92">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/30 dark:text-violet-200 dark:hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{gh.backToHome}</span>
            </Link>
            <MastermindBrandLockup brandName={t.brand.name} size="xs" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs dark:border-violet-400/30 dark:bg-[#171B3D]">
              <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-violet-300" aria-hidden="true" />
              <label htmlFor="gh-language-select" className="sr-only">
                {t.nav.languageLabel}
              </label>
              <select
                id="gh-language-select"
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

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
        {/* Intro Hero Card */}
        <section className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-md sm:p-8 dark:border-violet-400/25 dark:bg-[#141939]/90">
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-[#F3D299]">
              {t.portalHeroes.districtBadge}
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{gh.pageTitle}</h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-[#D8DCEB]/90">
              {gh.pageSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/citizen/register-grievance"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#A78BFA] px-5 py-2.5 text-xs font-bold text-white shadow-md transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[#F3D299] sm:text-sm"
              >
                <span>{gh.startSubmissionCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/citizen/track-grievance"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-white/10"
              >
                <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{gh.trackLink}</span>
              </Link>
              <Link
                to="/help"
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-white/10"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{gh.citizenHelpLink}</span>
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-[#D8DCEB]/80">
              {gh.startSubmissionNote}
            </p>
          </div>

          <div
            role="note"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/40 dark:text-amber-100 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{gh.accuracyBanner}</p>
          </div>
        </section>

        {/* Section A: Before Submitting */}
        <section aria-labelledby="gh-before-heading" className="space-y-4">
          <div className="flex items-start gap-2.5">
            <ClipboardList className="mt-1 h-5 w-5 shrink-0 text-indigo-600 dark:text-[#F3D299]" aria-hidden="true" />
            <div>
              <h2 id="gh-before-heading" className="text-xl font-bold sm:text-2xl">
                {gh.beforeHeading}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D8DCEB]/85">{gh.beforeSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {gh.beforeItems.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-xs dark:border-violet-400/25 dark:bg-[#171B3D]/85"
              >
                <h3 className="text-sm font-bold text-[#0B1026] sm:text-base dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#D8DCEB]/90">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Section B: Step-by-Step Process */}
        <section aria-labelledby="gh-steps-heading" className="space-y-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
            <div>
              <h2 id="gh-steps-heading" className="text-xl font-bold sm:text-2xl">
                {gh.stepsHeading}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D8DCEB]/85">{gh.stepsSubtitle}</p>
            </div>
          </div>
          <ol className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {gh.steps.map((step) => (
              <li
                key={step.id}
                className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-xs dark:border-violet-400/25 dark:bg-[#141939]/90"
              >
                <h3 className="text-sm font-bold text-indigo-800 sm:text-base dark:text-[#F3D299]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#E2E8F0]/90">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Section C: How MASTERmind AI Processes Your Grievance */}
        <section aria-labelledby="gh-processing-heading" className="space-y-4">
          <div className="flex items-start gap-2.5">
            <Cpu className="mt-1 h-5 w-5 shrink-0 text-indigo-600 dark:text-violet-300" aria-hidden="true" />
            <div>
              <h2 id="gh-processing-heading" className="text-xl font-bold sm:text-2xl">
                {gh.processingHeading}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D8DCEB]/85">{gh.processingSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {gh.processingItems.map((proc) => (
              <article
                key={proc.id}
                className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-xs dark:border-violet-400/25 dark:bg-[#171B3D]/85"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0B1026] sm:text-base dark:text-white">
                    {proc.title}
                  </h3>
                  {proc.badge && (
                    <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-violet-400/35 dark:bg-[#0B1026]/80 dark:text-[#F3D299]">
                      {proc.badge}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#D8DCEB]/90">
                  {proc.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Section D: After Submission */}
        <section aria-labelledby="gh-after-heading" className="space-y-4">
          <div className="flex items-start gap-2.5">
            <FileCheck2 className="mt-1 h-5 w-5 shrink-0 text-indigo-600 dark:text-cyan-300" aria-hidden="true" />
            <div>
              <h2 id="gh-after-heading" className="text-xl font-bold sm:text-2xl">
                {gh.afterHeading}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D8DCEB]/85">{gh.afterSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {gh.afterItems.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-xs dark:border-violet-400/25 dark:bg-[#141939]/90"
              >
                <h3 className="text-sm font-bold text-[#0B1026] sm:text-base dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#D8DCEB]/90">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Section E: Common Mistakes to Avoid */}
        <section aria-labelledby="gh-mistakes-heading" className="space-y-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <div>
              <h2 id="gh-mistakes-heading" className="text-xl font-bold sm:text-2xl">
                {gh.mistakesHeading}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D8DCEB]/85">{gh.mistakesSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {gh.mistakes.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-amber-300/60 bg-amber-50/70 p-5 shadow-xs dark:border-amber-400/30 dark:bg-amber-950/25"
              >
                <h3 className="text-sm font-bold text-amber-950 sm:text-base dark:text-amber-200">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-amber-900 sm:text-sm dark:text-amber-100/90">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Bottom Navigation CTA Card */}
        <section className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-sm dark:border-violet-400/25 dark:bg-[#171B3D]/90">
          <h2 className="text-lg font-bold sm:text-xl">{gh.bottomCtaHeading}</h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#D8DCEB]/90">{gh.bottomCtaBody}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/citizen/register-grievance"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
            >
              <span>{gh.startSubmissionCta}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to="/citizen/track-grievance"
              className="rounded-xl border border-indigo-300 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {gh.trackLink}
            </Link>
            <Link
              to="/help"
              className="rounded-xl border border-indigo-300 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {gh.citizenHelpLink}
            </Link>
            <Link
              to="/"
              className="rounded-xl border border-indigo-300 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/35 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {gh.backToHome}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
