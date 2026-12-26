import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Globe,
  HelpCircle,
  Info,
  LifeBuoy,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import type { FaqCategoryId } from '../../i18n/citizenHelpEn';
import type { SupportedLanguage } from '../../types/grievance';
import { MastermindBrandLockup } from '../../components/common/BrandLogo';

const CATEGORY_ORDER: FaqCategoryId[] = [
  'gettingStarted',
  'accountsLogin',
  'submission',
  'tracking',
  'aiClassification',
  'departments',
  'humanReview',
  'resolutionSla',
  'privacySecurity',
  'technicalProblems',
];

export function CitizenHelpPage() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | FaqCategoryId>('all');
  const [expandedIds, setExpandedIds] = useState<string[]>(['faq-what-is', 'faq-reg-compulsory']);

  const help = t.citizenHelp;

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return help.faqs.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const catLabel = help.categories[item.category].toLowerCase();
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [help.categories, help.faqs, searchQuery, selectedCategory]);

  const toggleFaq = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const expandAllVisible = () => {
    setExpandedIds(filteredFaqs.map((item) => item.id));
  };

  const collapseAllVisible = () => {
    setExpandedIds([]);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
  };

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
              <span>{help.backToHome}</span>
            </Link>
            <MastermindBrandLockup brandName={t.brand.name} size="xs" />
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 text-xs dark:border-violet-400/30 dark:bg-[#171B3D]">
              <Globe className="h-3.5 w-3.5 text-indigo-600 dark:text-violet-300" aria-hidden="true" />
              <label htmlFor="help-language-select" className="sr-only">
                {t.nav.languageLabel}
              </label>
              <select
                id="help-language-select"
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
        {/* Hero Intro */}
        <section className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-md sm:p-8 dark:border-violet-400/25 dark:bg-[#141939]/90">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-violet-500/20 dark:text-violet-300">
              <LifeBuoy className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-[#F3D299]">
                {t.portalHeroes.districtBadge}
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                {help.pageTitle}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-[#D8DCEB]/90">
                {help.pageSubtitle}
              </p>
            </div>
          </div>

          <div
            role="note"
            className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/40 dark:text-amber-100 sm:text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{help.prototypeBanner}</p>
          </div>
        </section>

        {/* Citizen Assistance 6-Step Guide */}
        <section aria-labelledby="citizen-guide-heading" className="space-y-4">
          <div className="space-y-1">
            <h2 id="citizen-guide-heading" className="text-xl font-bold sm:text-2xl">
              {help.guideHeading}
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#D8DCEB]/85">{help.guideSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {help.steps.map((step) => (
              <article
                key={step.id}
                className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-white/95 p-5 shadow-sm dark:border-violet-400/25 dark:bg-[#171B3D]/85"
              >
                <div className="space-y-2">
                  <h3 className="text-sm font-bold leading-snug text-[#0B1026] sm:text-base dark:text-white">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 sm:text-sm dark:text-[#D8DCEB]/90">
                    {step.summary}
                  </p>
                </div>
                {step.actionLabel && step.actionTo && (
                  <Link
                    to={step.actionTo}
                    className="inline-flex items-center gap-1 self-start text-xs font-bold text-indigo-700 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-[#F3D299]"
                  >
                    <span>{step.actionLabel}</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Direct Portal Support & Shortcuts */}
        <section
          aria-labelledby="citizen-support-heading"
          className="rounded-3xl border border-indigo-200/80 bg-white/95 p-6 shadow-sm dark:border-violet-400/25 dark:bg-[#141939]/85"
        >
          <h2 id="citizen-support-heading" className="text-lg font-bold sm:text-xl">
            {help.supportHeading}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#D8DCEB]/90">
            {help.supportBody}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/citizen/register-grievance"
              className="rounded-xl bg-[#0B1026] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
            >
              {help.supportLinks.registerGrievance}
            </Link>
            <Link
              to="/citizen/track-grievance"
              className="rounded-xl border border-indigo-300 px-4 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/40 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {help.supportLinks.trackGrievance}
            </Link>
            <Link
              to="/register"
              className="rounded-xl border border-indigo-300 px-4 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/40 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {help.supportLinks.createAccount}
            </Link>
            <Link
              to="/forgot-password"
              className="rounded-xl border border-indigo-300 px-4 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-violet-400/40 dark:text-violet-200 dark:hover:bg-white/10"
            >
              {help.supportLinks.forgotPassword}
            </Link>
          </div>
        </section>

        {/* Searchable, Categorized, Accessible FAQ Accordion */}
        <section aria-labelledby="citizen-faq-heading" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-indigo-600 dark:text-[#F3D299]" aria-hidden="true" />
                <h2 id="citizen-faq-heading" className="text-xl font-bold sm:text-2xl">
                  {help.faqHeading}
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-[#D8DCEB]/85">{help.faqSubtitle}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAllVisible}
                disabled={filteredFaqs.length === 0}
                className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-50 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-violet-200 dark:hover:bg-white/10"
              >
                {help.expandAllLabel}
              </button>
              <button
                type="button"
                onClick={collapseAllVisible}
                disabled={filteredFaqs.length === 0 || expandedIds.length === 0}
                className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-50 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-violet-200 dark:hover:bg-white/10"
              >
                {help.collapseAllLabel}
              </button>
            </div>
          </div>

          {/* Search Input */}
          <div className="rounded-2xl border border-indigo-200/80 bg-white/95 p-4 shadow-sm space-y-4 dark:border-violet-400/25 dark:bg-[#141939]/90">
            <div>
              <label htmlFor="faq-search" className="mb-1.5 block text-xs font-bold">
                {help.searchLabel}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="faq-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={help.searchPlaceholder}
                  className="w-full rounded-xl border border-indigo-200 bg-white py-2.5 pl-10 pr-10 text-sm text-[#0B1026] placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF] dark:placeholder:text-[#CBD5E1]/50"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={help.clearSearch}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* 10 Category Filter Buttons */}
            <div className="flex flex-wrap gap-2" role="group" aria-label={help.faqHeading}>
              <button
                type="button"
                aria-pressed={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                  selectedCategory === 'all'
                    ? 'bg-[#0B1026] text-white dark:bg-violet-500 dark:text-[#0B1026]'
                    : 'border border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-[#D8DCEB] dark:hover:bg-white/10'
                }`}
              >
                {help.allCategoriesLabel}
              </button>
              {CATEGORY_ORDER.map((catId) => {
                const active = selectedCategory === catId;
                return (
                  <button
                    key={catId}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(catId)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                      active
                        ? 'bg-[#0B1026] text-white dark:bg-violet-500 dark:text-[#0B1026]'
                        : 'border border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-[#D8DCEB] dark:hover:bg-white/10'
                    }`}
                  >
                    {help.categories[catId]}
                  </button>
                );
              })}
            </div>

            <p aria-live="polite" className="text-xs font-medium text-slate-600 dark:text-[#D8DCEB]/80">
              {filteredFaqs.length} {help.resultsCountSuffix}
            </p>
          </div>

          {/* Empty State or Accordion List */}
          {filteredFaqs.length === 0 ? (
            <div className="rounded-2xl border border-indigo-200/80 bg-white/95 p-8 text-center shadow-sm dark:border-violet-400/25 dark:bg-[#141939]/90">
              <p className="text-base font-bold">{help.emptySearchTitle}</p>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-[#D8DCEB]/85">
                {help.emptySearchBody}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-xl bg-[#0B1026] px-4 py-2 text-xs font-bold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026]"
              >
                {help.resetFiltersBtn}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFaqs.map((faq) => {
                const isOpen = expandedIds.includes(faq.id);
                const btnId = `${faq.id}-btn`;
                const panelId = `${faq.id}-panel`;
                return (
                  <article
                    key={faq.id}
                    className="overflow-hidden rounded-2xl border border-indigo-200/80 bg-white/95 shadow-xs transition dark:border-violet-400/25 dark:bg-[#171B3D]/85"
                  >
                    <h3>
                      <button
                        id={btnId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleFaq(faq.id)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-indigo-50/70 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5"
                      >
                        <div className="space-y-1">
                          <span className="inline-block rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-violet-400/35 dark:bg-[#0B1026]/80 dark:text-[#F3D299]">
                            {help.categories[faq.category]}
                          </span>
                          <span className="block text-sm font-bold text-[#0B1026] sm:text-base dark:text-white">
                            {faq.question}
                          </span>
                        </div>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 dark:text-violet-300 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    {isOpen && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={btnId}
                        className="border-t border-indigo-100 px-5 py-4 text-sm leading-relaxed text-slate-700 dark:border-violet-400/20 dark:text-[#E2E8F0]"
                      >
                        {faq.answer}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
