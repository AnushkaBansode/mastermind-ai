import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { MastermindLogo } from '../common/BrandLogo';
import { PortalInfoModal, type PortalInfoModalContent } from '../common/PortalInfoModal';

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

type TopicDetail = PortalInfoModalContent;

export function LandingGovFooter() {
  const { t } = useLanguage();
  const [activeTopicKey, setActiveTopicKey] = useState<InfoTopicKey | null>(null);

  const activeTopic = useMemo<TopicDetail | null>(() => {
    if (!activeTopicKey) return null;
    const details: Record<InfoTopicKey, TopicDetail> = {
      aboutPortal: {
        title: t.footer.contact.portalOverview,
        statusBadge: t.footer.bottomEcosystem,
        summary: t.footer.topicBodies.portalOverviewSummary,
        sections: [
          {
            heading: t.footer.topicBodies.portalOverviewObjectivesHeading,
            body: t.footer.topicBodies.portalOverviewObjectivesBody,
          },
          {
            heading: t.footer.topicBodies.portalOverviewAiHeading,
            body: t.footer.topicBodies.portalOverviewAiBody,
          },
          {
            heading: t.footer.topicBodies.portalOverviewStaffHeading,
            body: t.footer.topicBodies.portalOverviewStaffBody,
          },
        ],
        ctaLabel: t.footer.importantLinks.registration,
        ctaTo: '/citizen/register-grievance',
      },
      mission: {
        title: t.footer.aboutLinks.mission,
        summary: `${t.brand.tagline} ${t.footer.topicBodies.mission}`,
      },
      howItWorks: {
        title: t.footer.aboutLinks.howItWorks,
        summary: t.footer.topicBodies.howItWorks,
      },
      aiManagement: {
        title: t.footer.aboutLinks.aiManagement,
        summary: t.footer.topicBodies.aiManagement,
      },
      humanOversight: {
        title: t.footer.aboutLinks.humanOversight,
        summary: t.footer.topicBodies.humanOversight,
      },
      classification: {
        title: t.footer.serviceLinks.classification,
        summary: t.footer.topicBodies.classification,
      },
      privacy: {
        title: t.footer.policyLinks.privacy,
        summary: t.footer.topicBodies.privacy,
      },
      terms: {
        title: t.footer.policyLinks.terms,
        summary: t.footer.topicBodies.terms,
      },
      accessibility: {
        title: t.footer.policyLinks.accessibility,
        summary: t.footer.topicBodies.accessibility,
      },
      disclaimer: {
        title: t.footer.policyLinks.disclaimer,
        summary: t.footer.disclaimerText,
      },
      websiteInfo: {
        title: t.footer.policyLinks.websiteInfo,
        summary: `${t.brand.name} — ${t.footer.bottomEcosystem}. ${t.footer.topicBodies.websiteInfo}`,
      },
      helpSupport: {
        title: t.footer.importantLinks.helpSupport,
        summary: t.footer.topicBodies.helpSupport,
        ctaLabel: t.citizenHelp.pageTitle,
        ctaTo: '/help',
      },
      faq: {
        title: t.footer.contact.faq,
        summary: t.footer.topicBodies.faq,
        ctaLabel: t.citizenHelp.pageTitle,
        ctaTo: '/help',
      },
    };
    return details[activeTopicKey];
  }, [activeTopicKey, t]);

  const openInfoTopic = (key: InfoTopicKey) => {
    setActiveTopicKey(key);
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
                <Link to="/privacy-policy" className={linkClass}>
                  {t.footer.policyLinks.privacy}
                </Link>
              </li>
              <li>
                <Link to="/terms-of-use" className={linkClass}>
                  {t.footer.policyLinks.terms}
                </Link>
              </li>
              <li>
                <Link to="/accessibility" className={linkClass}>
                  {t.footer.policyLinks.accessibility}
                </Link>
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
                <Link to="/help" className={linkClass}>
                  {t.footer.contact.citizenAssistance}
                </Link>
              </li>
              <li>
                <Link to="/grievance-help" className={linkClass}>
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

      <PortalInfoModal
        content={activeTopic}
        closeLabel={t.footer.closeDialog}
        onClose={() => setActiveTopicKey(null)}
      />
    </footer>
  );
}
