import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  Bug,
  CheckCircle2,
  Cpu,
  Eye,
  FileText,
  HelpCircle,
  History,
  Info,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LANDING_COPY } from '../i18n/landingCopy';
import { grievanceService } from '../services/grievanceService';
import type { CategoryMasterRecord } from '../types/grievance';
import { AccessibilityControls } from '../components/public/AccessibilityControls';
import { CategoryCard, type GroupedCategoryItem } from '../components/public/CategoryCard';
import { FAQAccordion } from '../components/public/FAQAccordion';
import { FeatureCard } from '../components/public/FeatureCard';
import { HelpContactModal } from '../components/public/HelpContactModal';
import { Hero } from '../components/public/Hero';
import { LanguageSelector } from '../components/public/LanguageSelector';
import { PublicLayout } from '../components/public/PublicLayout';
import { ServiceCard } from '../components/public/ServiceCard';

const FEATURE_ICONS = {
  security: ShieldCheck,
  ai: Cpu,
  human: Users,
  transparency: BarChart3,
};

const HOW_IT_WORKS_ICONS = [
  FileText,
  Cpu,
  MessageSquarePlus,
  UserCheck,
  Building2,
  Eye,
  CheckCircle2,
];

const SERVICE_ICONS = {
  submit: FileText,
  track: Search,
  history: History,
  notifications: Bell,
  support: HelpCircle,
};

const SERVICE_ACCENTS = {
  submit: 'bg-[#E6F4F1] text-[#0F766E] border-[#99D5CC]',
  track: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  history: 'bg-[#F1F5F9] text-[#0B1F3A] border-[#CBD5E1]',
  notifications: 'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]',
  support: 'bg-[#E6F4F1] text-[#0F766E] border-[#99D5CC]',
};

const INITIAL_VISIBLE_CATEGORIES = 8;

export function PublicLandingPage() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language];
  const location = useLocation();

  const [rawCategories, setRawCategories] = useState<CategoryMasterRecord[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);
  const [showAllCategories, setShowAllCategories] = useState(false);

  const [helpModalMode, setHelpModalMode] = useState<'feedback' | 'issue' | null>(null);

  const configuredContactEmail = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim();

  const loadCategories = useCallback(async () => {
    setCatLoading(true);
    setCatError(null);
    try {
      const data = await grievanceService.listCategoriesLive();
      setRawCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setRawCategories([]);
      setCatError(
        err instanceof Error ? err.message : 'Unable to reach /api/categories on the backend.'
      );
    } finally {
      setCatLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        window.setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    }
  }, [location.hash]);

  const groupedCategories = useMemo<GroupedCategoryItem[]>(() => {
    const map = new Map<string, CategoryMasterRecord[]>();
    for (const record of rawCategories) {
      const key = record.category?.trim();
      if (!key) continue;
      const list = map.get(key) ?? [];
      list.push(record);
      map.set(key, list);
    }

    return Array.from(map.entries()).map(([categoryName, items]) => {
      const slaValues = items
        .map((r) => r.sla_days)
        .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
      return {
        categoryName,
        subcategoryCount: items.length,
        minSlaDays: slaValues.length > 0 ? Math.min(...slaValues) : null,
        maxSlaDays: slaValues.length > 0 ? Math.max(...slaValues) : null,
        hasSensitive: items.some((r) => r.sensitive),
        sampleSubcategories: items
          .map((r) => r.subcategory)
          .filter(Boolean)
          .slice(0, 2),
      };
    });
  }, [rawCategories]);

  const visibleCategories = showAllCategories
    ? groupedCategories
    : groupedCategories.slice(0, INITIAL_VISIBLE_CATEGORIES);

  return (
    <PublicLayout>
      {/* 1. Hero Section */}
      <Hero />

      {/* 2. Deep Navy Platform Feature Strip (bridges Hero & Content like mockup) */}
      <section aria-label={copy.features.sectionLabel} className="relative z-10 -mt-8 px-4 sm:px-6 lg:px-8">
        <div className="hc-navy-band mx-auto max-w-7xl rounded-2xl bg-[#0B1F3A] p-4 shadow-lg sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {copy.features.items.map((item) => (
              <FeatureCard
                key={item.id}
                icon={FEATURE_ICONS[item.id]}
                title={item.title}
                description={item.description}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 3. How It Works (7-stage workflow) */}
      <section id="how-it-works" className="scroll-mt-28 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-3xl">
                {copy.howItWorks.title}
              </h2>
              <p className="hc-muted mt-1.5 max-w-2xl text-sm text-[#4A5B70]">
                {copy.howItWorks.subtitle}
              </p>
            </div>
            <Link
              to="/submit"
              className="hc-accent inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline"
            >
              <span>{copy.howItWorks.viewAll}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <ol className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {copy.howItWorks.steps.map((step, idx) => {
              const Icon = HOW_IT_WORKS_ICONS[idx] ?? CheckCircle2;
              return (
                <li
                  key={step.step}
                  className="hc-card relative flex flex-col items-start rounded-xl border border-[#D5DCE4] bg-white p-4 shadow-xs xl:items-center xl:text-center"
                >
                  <div className="flex w-full items-center gap-3 xl:flex-col xl:gap-2">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#0F766E]/30 bg-[#E6F4F1] text-[#0F766E]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#0B1F3A] text-[10px] font-bold text-white">
                        {step.step}
                      </span>
                    </div>
                    <h3 className="hc-text text-sm font-bold leading-snug text-[#0B1F3A] xl:text-xs">
                      {step.title}
                    </h3>
                  </div>
                  <p className="hc-muted mt-2 text-xs leading-relaxed text-[#4A5B70]">
                    {step.description}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 4. Services + Live Categories + Right Utility Sidebar (matching mockup grid) */}
      <section className="hc-surface-alt border-y border-[#E2E8F0] bg-[#F1F4F7] py-14 sm:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Main Left Column */}
          <div className="space-y-12 lg:col-span-8 xl:col-span-9">
            {/* Citizen Services */}
            <div id="services" className="scroll-mt-28">
              <div className="mb-5">
                <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A]">
                  {copy.services.title}
                </h2>
                <p className="hc-muted mt-1 text-sm text-[#4A5B70]">{copy.services.subtitle}</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
                {copy.services.items.map((svc) => (
                  <ServiceCard
                    key={svc.id}
                    icon={SERVICE_ICONS[svc.id]}
                    title={svc.title}
                    description={svc.description}
                    ctaLabel={svc.cta}
                    to={svc.to}
                    accentClass={SERVICE_ACCENTS[svc.id]}
                  />
                ))}
              </div>
            </div>

            {/* Grievance Categories (Live from Backend API Only — No Fabrication) */}
            <div id="categories" className="scroll-mt-28">
              <div className="mb-5 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A]">
                    {copy.categories.title}
                  </h2>
                  <p className="hc-muted mt-1 text-sm text-[#4A5B70]">{copy.categories.subtitle}</p>
                </div>
                {!catLoading && !catError && groupedCategories.length > 0 ? (
                  <span className="hc-card inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#99D5CC] bg-[#E6F4F1] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
                    {copy.categories.liveSourceBadge}
                  </span>
                ) : null}
              </div>

              {catLoading ? (
                <div
                  role="status"
                  className="hc-card flex flex-col items-center justify-center gap-3 rounded-xl border border-[#D5DCE4] bg-white px-6 py-10 text-center"
                >
                  <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" aria-hidden="true" />
                  <p className="hc-muted text-sm font-medium text-[#4A5B70]">
                    {copy.categories.loading}
                  </p>
                </div>
              ) : catError ? (
                <div
                  role="alert"
                  className="hc-card rounded-xl border border-amber-300 bg-white p-6 shadow-xs"
                >
                  <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="hc-surface-alt flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-100 text-amber-800">
                        <AlertCircle className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="hc-text text-sm font-bold text-[#0B1F3A]">
                          {copy.categories.errorTitle}
                        </h3>
                        <p className="hc-muted mt-1 max-w-xl text-xs leading-relaxed text-[#4A5B70]">
                          {copy.categories.errorBody}
                        </p>
                        <p className="hc-accent mt-1.5 font-mono text-[11px] font-medium text-amber-800">{catError}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadCategories()}
                      className="hc-btn-secondary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#0B1F3A]/30 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F1F4F7]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copy.categories.retry}</span>
                    </button>
                  </div>
                </div>
              ) : groupedCategories.length === 0 ? (
                <div className="hc-card rounded-xl border border-[#D5DCE4] bg-white p-6 text-center">
                  <Info className="mx-auto h-6 w-6 text-[#4A5B70]" aria-hidden="true" />
                  <h3 className="hc-text mt-2 text-sm font-bold text-[#0B1F3A]">
                    {copy.categories.emptyTitle}
                  </h3>
                  <p className="hc-muted mt-1 text-xs text-[#4A5B70]">{copy.categories.emptyBody}</p>
                </div>
              ) : (
                <>
                  <p className="hc-muted mb-3 text-xs font-medium text-[#4A5B70]">
                    {copy.categories.showingCount}{' '}
                    <strong className="hc-text text-[#0B1F3A]">{groupedCategories.length}</strong>
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {visibleCategories.map((item) => (
                      <CategoryCard key={item.categoryName} item={item} />
                    ))}
                  </div>
                  {groupedCategories.length > INITIAL_VISIBLE_CATEGORIES ? (
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => setShowAllCategories((prev) => !prev)}
                        className="hc-accent inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                      >
                        {showAllCategories
                          ? copy.categories.showLessToggle
                          : `${copy.categories.viewAllToggle} (${groupedCategories.length})`}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>

          {/* Right Utility Sidebar (Accessibility + Language + About) */}
          <aside className="space-y-5 lg:col-span-4 xl:col-span-3" aria-label="Utilities and project information">
            <AccessibilityControls variant="card" />
            <LanguageSelector variant="buttons" idSuffix="sidebar" />

            <div
              id="about"
              className="hc-card scroll-mt-28 rounded-xl border border-amber-300/80 bg-[#FFFBEB] p-5 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <h3 className="hc-text text-sm font-bold text-[#0B1F3A]">
                  {copy.aboutCard.title}
                </h3>
              </div>
              <p className="hc-muted mt-2 text-xs leading-relaxed text-[#4A5B70]">
                {copy.aboutCard.body}
              </p>
              <Link
                to="/about"
                className="hc-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
              >
                <span>{copy.aboutCard.learnMore}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      </section>

      {/* 5. Transparency & Privacy Information + Accountability Loop USP */}
      <section className="py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="hc-navy-band mb-10 rounded-2xl bg-[#0B1F3A] px-6 py-6 text-white shadow-sm sm:px-8">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5EEAD4]">
              AI-Powered Resolution Accountability Loop
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-semibold text-white sm:text-sm">
              {[
                'Understand',
                'Detect Duplicates',
                'Apply Policy',
                'Route',
                'Monitor SLA',
                'Escalate',
                'Resolve',
                'Verify',
                'Close or Reopen',
              ].map((step, idx, arr) => (
                <span key={step} className="inline-flex items-center gap-3">
                  <span>{step}</span>
                  {idx < arr.length - 1 ? (
                    <span aria-hidden="true" className="text-[#5EEAD4]/80">
                      →
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>

          <div className="max-w-2xl">
            <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A]">
              {copy.transparency.title}
            </h2>
            <p className="hc-muted mt-1.5 text-sm text-[#4A5B70]">
              {copy.transparency.subtitle}
            </p>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="hc-card rounded-xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0F766E]">
                  <UserCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text text-base font-bold text-[#0B1F3A]">
                  {copy.transparency.aiTitle}
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5">
                {copy.transparency.aiPoints.map((point) => (
                  <li key={point} className="hc-muted flex items-start gap-2.5 text-xs leading-relaxed text-[#4A5B70]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="hc-card rounded-xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#0B1F3A]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text text-base font-bold text-[#0B1F3A]">
                  {copy.transparency.privacyTitle}
                </h3>
              </div>
              <ul className="mt-4 space-y-2.5">
                {copy.transparency.privacyPoints.map((point) => (
                  <li key={point} className="hc-muted flex items-start gap-2.5 text-xs leading-relaxed text-[#4A5B70]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="hc-surface-alt mt-5 flex items-start gap-2.5 rounded-xl border border-[#CBD5E1] bg-[#F1F4F7] p-4 text-xs text-[#334155]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" aria-hidden="true" />
            <p className="hc-muted leading-relaxed">{copy.transparency.noCertClaimNote}</p>
          </div>
        </div>
      </section>

      {/* 6. FAQs & Need Help / Contact */}
      <section className="hc-surface-alt border-t border-[#E2E8F0] bg-[#F1F4F7] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl space-y-14 px-4 sm:px-6 lg:px-8">
          {/* FAQs */}
          <div id="faqs" className="scroll-mt-28">
            <div className="mb-6">
              <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A]">
                {copy.faqs.title}
              </h2>
              <p className="hc-muted mt-1 text-sm text-[#4A5B70]">{copy.faqs.subtitle}</p>
            </div>
            <FAQAccordion items={copy.faqs.items} />
          </div>

          {/* Need Help & Contact */}
          <div id="contact" className="scroll-mt-28">
            <div className="mb-6">
              <h2 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A]">
                {copy.contact.title}
              </h2>
              <p className="hc-muted mt-1 text-sm text-[#4A5B70]">{copy.contact.subtitle}</p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Contact Info (Verified/Configured only!) */}
              <div className="hc-card flex flex-col rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0F766E]">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text mt-3 text-sm font-bold text-[#0B1F3A]">
                  {copy.contact.contactTitle}
                </h3>
                {configuredContactEmail ? (
                  <p className="hc-muted mt-1.5 flex-1 text-xs leading-relaxed text-[#4A5B70]">
                    {copy.contact.contactConfiguredPrefix}{' '}
                    <a
                      href={`mailto:${configuredContactEmail}`}
                      className="hc-accent font-semibold text-[#0F766E] underline"
                    >
                      {configuredContactEmail}
                    </a>
                  </p>
                ) : (
                  <p className="hc-muted mt-1.5 flex-1 text-xs leading-relaxed text-[#4A5B70]">
                    {copy.contact.contactUnconfigured}
                  </p>
                )}
              </div>

              {/* Report Technical Issue */}
              <div className="hc-card flex flex-col rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0B1F3A]">
                  <Bug className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text mt-3 text-sm font-bold text-[#0B1F3A]">
                  {copy.contact.issueTitle}
                </h3>
                <p className="hc-muted mt-1.5 flex-1 text-xs leading-relaxed text-[#4A5B70]">
                  {copy.contact.issueDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setHelpModalMode('issue')}
                  className="hc-btn-secondary mt-4 inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-lg border border-[#0B1F3A]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:border-[#0F766E] hover:text-[#0F766E]"
                >
                  <span>{copy.contact.issueCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Share Feedback */}
              <div className="hc-card flex flex-col rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0F766E]">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text mt-3 text-sm font-bold text-[#0B1F3A]">
                  {copy.contact.feedbackTitle}
                </h3>
                <p className="hc-muted mt-1.5 flex-1 text-xs leading-relaxed text-[#4A5B70]">
                  {copy.contact.feedbackDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setHelpModalMode('feedback')}
                  className="hc-btn-primary mt-4 inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D5F59]"
                >
                  <span>{copy.contact.feedbackCta}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HelpContactModal mode={helpModalMode} onClose={() => setHelpModalMode(null)} />
    </PublicLayout>
  );
}
