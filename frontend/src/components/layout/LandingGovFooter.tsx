import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { MastermindLogo } from '../common/BrandLogo';

type InfoTopicKey =
  | 'aboutPortal'
  | 'mission'
  | 'howItWorks'
  | 'aiManagement'
  | 'humanOversight'
  | 'classification'
  | 'privacy'
  | 'terms'
  | 'accessibility'
  | 'disclaimer'
  | 'websiteInfo'
  | 'helpSupport'
  | 'faq';

interface TopicDetail {
  title: string;
  body: string;
}

export function LandingGovFooter() {
  const { t } = useLanguage();
  const [activeTopic, setActiveTopic] = useState<TopicDetail | null>(null);

  useEffect(() => {
    if (!activeTopic) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTopic(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTopic]);

  const openInfoTopic = (key: InfoTopicKey) => {
    const details: Record<InfoTopicKey, TopicDetail> = {
      aboutPortal: {
        title: t.footer.aboutLinks.aboutPortal,
        body: t.landing.infoBody,
      },
      mission: {
        title: t.footer.aboutLinks.mission,
        body: `${t.brand.tagline} Built around transparent multilingual intake, deterministic policy enforcement, proactive SLA escalation, and accountable departmental resolution for Nanded District workflows.`,
      },
      howItWorks: {
        title: t.footer.aboutLinks.howItWorks,
        body: '1. Sign in via a verified session and describe the issue by text or voice (Marathi, Hindi, English, or code-mixed). 2. Review extracted fields, answer optional clarification prompts, and explicitly confirm submission. 3. The multi-agent backend assigns an eligible department, predicts SLA risk, links duplicate incidents without merging individual tickets, and routes sensitive or uncertain cases to Human Review.',
      },
      aiManagement: {
        title: t.footer.aboutLinks.aiManagement,
        body: 'Specialized intake, extraction, clarification, classification, RAG precedent retrieval, duplicate detection, and SLA prediction work through shared PostgreSQL workflow state. Every automated decision includes inspectable structured rationale and supporting evidence rather than opaque chatbot answers.',
      },
      humanOversight: {
        title: t.footer.aboutLinks.humanOversight,
        body: 'Deterministic backend policy rules require authorized HUMAN_REVIEWER / SUPERVISOR approval before sensitive, identity-hiding, or low-confidence grievances can be resolved or closed. AI_SYSTEM and ordinary officers are blocked at the API layer from closing protected cases autonomously.',
      },
      classification: {
        title: t.footer.serviceLinks.classification,
        body: 'Complaint categories and responsible departments are validated strictly against the 30-category official Category Master and 20-department directory stored in PostgreSQL. Low-confidence predictions remain unresolved until reviewed by authorized personnel.',
      },
      privacy: {
        title: t.footer.policyLinks.privacy,
        body: 'PII redaction protects complainant details before external LLM calls where enabled, and sensitive or identity-hiding grievances are isolated from external tracing. Citizens only access their own scoped session grievances and never view internal AI execution traces or confidential officer remarks.',
      },
      terms: {
        title: t.footer.policyLinks.terms,
        body: 'Access to Officer, Department, Human Review, and Collector portals requires backend-verified authentication tokens and role authorization. Every status change and human review action requires structured reasoning recorded in immutable audit logs.',
      },
      accessibility: {
        title: t.footer.policyLinks.accessibility,
        body: 'Designed with semantic HTML landmarks, keyboard-focusable controls, reduced-motion support, dark/light contrast compliance, and full English, Marathi (Unicode Devanagari), and Hindi localization.',
      },
      disclaimer: {
        title: t.footer.policyLinks.disclaimer,
        body: t.footer.disclaimerText,
      },
      websiteInfo: {
        title: t.footer.policyLinks.websiteInfo,
        body: `${t.brand.name} — ${t.footer.bottomEcosystem}. React + TypeScript frontend integrated with a FastAPI, LangGraph, and PostgreSQL backend architecture for Nanded District civic redressal workflows.`,
      },
      helpSupport: {
        title: t.footer.importantLinks.helpSupport,
        body: 'Citizens can begin filing or tracking grievances right away using the Verified Citizen Session option in the Sign-In card, or review account onboarding and credential recovery guidance on the Registration and Forgot Password pages.',
      },
      faq: {
        title: t.footer.contact.faq,
        body: 'Q: Which languages are supported? English, Marathi, Hindi, and code-mixed complaints via text or voice. Q: Is a separate registration required for citizens? No — verified citizen sessions let you register and track grievances right away while email/password registration awaits backend enablement. Q: Are sensitive cases resolved automatically? Never; deterministic policy locks require authorized human reviewer approval.',
      },
    };
    setActiveTopic(details[key]);
  };

  const headingClass =
    'w-full border-b border-[#E7C68E]/35 pb-2.5 text-[13px] font-bold uppercase tracking-[0.13em] text-white';
  const listClass = 'space-y-2.5';
  const linkClass =
    'block text-left text-sm leading-relaxed text-[#E2E8F0]/90 transition hover:text-[#F3D299] focus-visible:outline-2 focus-visible:outline-[#F3D299]';

  return (
    <footer className="relative border-t border-[#E7C68E]/25 bg-[#050816] text-[#E2E8F0]">
      {/* Classic subtle top saffron-gold & indigo civic border */}
      <div
        aria-hidden="true"
        className="h-0.5 w-full bg-gradient-to-r from-[#D97706]/85 via-[#F3D299] to-[#6366F1]/80"
      />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-5">
          {/* Column 1: ABOUT MASTERmind AI */}
          <div className="flex flex-col space-y-4">
            <h3 className={headingClass}>{t.footer.aboutHeading}</h3>
            <ul className={listClass}>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('aboutPortal')}
                  className={linkClass}
                >
                  {t.footer.aboutLinks.aboutPortal}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('mission')}
                  className={linkClass}
                >
                  {t.footer.aboutLinks.mission}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('howItWorks')}
                  className={linkClass}
                >
                  {t.footer.aboutLinks.howItWorks}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('aiManagement')}
                  className={linkClass}
                >
                  {t.footer.aboutLinks.aiManagement}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('humanOversight')}
                  className={linkClass}
                >
                  {t.footer.aboutLinks.humanOversight}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 2: IMPORTANT LINKS */}
          <div className="flex flex-col space-y-4">
            <h3 className={headingClass}>{t.footer.importantLinksHeading}</h3>
            <ul className={listClass}>
              <li>
                <Link to="/" className={linkClass}>
                  {t.footer.importantLinks.home}
                </Link>
              </li>
              <li>
                <Link to="/citizen/dashboard" className={linkClass}>
                  {t.footer.importantLinks.citizenPortal}
                </Link>
              </li>
              <li>
                <Link to="/citizen/register-grievance" className={linkClass}>
                  {t.footer.importantLinks.registration}
                </Link>
              </li>
              <li>
                <Link to="/citizen/track-grievance" className={linkClass}>
                  {t.footer.importantLinks.track}
                </Link>
              </li>
              <li>
                <Link to="/officer/dashboard" className={linkClass}>
                  {t.footer.importantLinks.officerPortal}
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('helpSupport')}
                  className={linkClass}
                >
                  {t.footer.importantLinks.helpSupport}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: SERVICES */}
          <div className="flex flex-col space-y-4">
            <h3 className={headingClass}>{t.footer.servicesHeading}</h3>
            <ul className={listClass}>
              <li>
                <Link to="/citizen/register-grievance" className={linkClass}>
                  {t.footer.serviceLinks.multilingualIntake}
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('classification')}
                  className={linkClass}
                >
                  {t.footer.serviceLinks.classification}
                </button>
              </li>
              <li>
                <Link to="/citizen/track-grievance" className={linkClass}>
                  {t.footer.serviceLinks.tracking}
                </Link>
              </li>
              <li>
                <Link to="/department/dashboard" className={linkClass}>
                  {t.footer.serviceLinks.departmentResolution}
                </Link>
              </li>
              <li>
                <Link to="/human-review/dashboard" className={linkClass}>
                  {t.footer.serviceLinks.humanEscalation}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: POLICIES AND INFORMATION */}
          <div className="flex flex-col space-y-4">
            <h3 className={headingClass}>{t.footer.policiesHeading}</h3>
            <ul className={listClass}>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('privacy')}
                  className={linkClass}
                >
                  {t.footer.policyLinks.privacy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('terms')}
                  className={linkClass}
                >
                  {t.footer.policyLinks.terms}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('accessibility')}
                  className={linkClass}
                >
                  {t.footer.policyLinks.accessibility}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('disclaimer')}
                  className={linkClass}
                >
                  {t.footer.policyLinks.disclaimer}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('websiteInfo')}
                  className={linkClass}
                >
                  {t.footer.policyLinks.websiteInfo}
                </button>
              </li>
            </ul>
          </div>

          {/* Column 5: CONTACT AND SUPPORT */}
          <div className="flex flex-col space-y-4">
            <h3 className={headingClass}>{t.footer.contactHeading}</h3>
            <ul className={listClass}>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('aboutPortal')}
                  className={linkClass}
                >
                  {t.footer.contact.portalOverview}
                </button>
              </li>
              <li>
                <Link to="/citizen/dashboard" className={linkClass}>
                  {t.footer.contact.citizenAssistance}
                </Link>
              </li>
              <li>
                <Link to="/citizen/register-grievance" className={linkClass}>
                  {t.footer.contact.submissionHelp}
                </Link>
              </li>
              <li>
                <Link to="/register" className={linkClass}>
                  {t.footer.contact.accountAssistance}
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openInfoTopic('faq')}
                  className={linkClass}
                >
                  {t.footer.contact.faq}
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar */}
      <div className="border-t border-white/12 bg-[#030510] px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex items-center gap-3.5">
            <MastermindLogo className="h-11 w-11 shrink-0 drop-shadow-[0_4px_16px_rgba(56,189,248,0.25)]" />
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="mm-brand-gradient-dark font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] text-lg font-extrabold tracking-[0.01em]">
                {t.brand.name}
              </span>
              <span className="text-sm font-normal text-[#F3D299]">
                · {t.footer.bottomEcosystem}
              </span>
            </p>
          </div>

          <p className="text-xs text-[#94A3B8] sm:text-right">{t.footer.copyrightText}</p>
        </div>
      </div>

      {/* Accessible Informational Modal for Footer Topics */}
      {activeTopic && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="footer-topic-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setActiveTopic(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E7C68E]/35 bg-[#0B1026] p-6 text-[#F5F3FF] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#F3D299]" />
                <h2 id="footer-topic-dialog-title" className="text-base font-bold text-white">
                  {activeTopic.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                aria-label={t.footer.closeDialog}
                className="rounded-lg p-1 text-[#CBD5E1] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#E2E8F0]">
              {activeTopic.body}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                className="rounded-xl border border-[#E7C68E]/40 bg-[#171B3D] px-4 py-2 text-xs font-semibold text-[#F3D299] hover:bg-[#1E2554]"
              >
                {t.footer.closeDialog}
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
