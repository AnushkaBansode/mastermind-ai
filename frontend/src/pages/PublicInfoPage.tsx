import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LANDING_COPY } from '../i18n/landingCopy';
import { PublicLayout } from '../components/public/PublicLayout';

export type PublicInfoSlug = 'about' | 'privacy' | 'terms' | 'accessibility' | 'help' | 'sitemap';

interface PublicInfoPageProps {
  page: PublicInfoSlug;
}

export function PublicInfoPage({ page }: PublicInfoPageProps) {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language];

  const renderBody = () => {
    switch (page) {
      case 'about':
        return {
          title: copy.footer.links.about,
          lead: copy.aboutCard.body,
          points: [
            copy.tagline,
            copy.description,
            ...copy.transparency.aiPoints.slice(0, 2),
          ],
        };
      case 'privacy':
        return {
          title: copy.footer.links.privacy,
          lead: copy.transparency.subtitle,
          points: [...copy.transparency.privacyPoints, copy.transparency.noCertClaimNote],
        };
      case 'terms':
        return {
          title: copy.footer.links.terms,
          lead: 'Terms governing use of the MASTERmind AI public grievance interface.',
          points: [
            'This platform supports multilingual grievance intake, status tracking, and structured review workflows with human oversight.',
            'Do not submit passwords, financial account details, or urgent life-safety emergencies through this web form.',
            'Notifications are currently recorded as simulated in-portal entries; external SMS, phone call, or email delivery is not enabled.',
            'Staff portals are restricted to authenticated users with authorized backend credentials.',
          ],
        };
      case 'accessibility':
        return {
          title: copy.footer.links.accessibility,
          lead: copy.accessibility.screenReaderNote,
          points: [
            'Font size scaling controls (A-, A, A+) adjust root typography across 87.5%, 100%, 112.5%, and 125%.',
            'High Contrast mode applies strong black/white surfaces, crisp borders, and high-visibility yellow focus indicators.',
            'All interactive elements include accessible labels, keyboard navigation support, and a Skip to Main Content link.',
            'Interface copy supports English, Hindi (हिन्दी), and Marathi (मराठी) via the language selector.',
          ],
        };
      case 'help':
        return {
          title: copy.footer.links.help,
          lead: copy.contact.subtitle,
          points: [
            'Use "Register a Grievance" (/submit) to start a new text or voice-transcript intake draft.',
            'Use "Track Grievance" (/track) with the reference ID issued after confirmation.',
            'Review the FAQs section on the Home page for answers about AI review, sessions, and live categories.',
            copy.contact.contactUnconfigured,
          ],
        };
      case 'sitemap':
        return {
          title: copy.footer.links.sitemap,
          lead: 'Complete route structure for the MASTERmind AI frontend.',
          links: [
            { label: copy.nav.home, to: '/' },
            { label: copy.nav.registerGrievance, to: '/submit' },
            { label: copy.hero.ctaTrack, to: '/track' },
            { label: copy.footer.links.login, to: '/login' },
            { label: copy.footer.links.citizenPortal, to: '/citizen' },
            { label: copy.footer.links.officerPortal, to: '/officer' },
            { label: copy.footer.links.reviewerPortal, to: '/reviewer' },
            { label: copy.footer.links.supervisorPortal, to: '/supervisor' },
            { label: copy.footer.links.about, to: '/about' },
            { label: copy.footer.links.privacy, to: '/privacy' },
            { label: copy.footer.links.terms, to: '/terms' },
            { label: copy.footer.links.accessibility, to: '/accessibility' },
            { label: copy.footer.links.help, to: '/help' },
          ],
        };
    }
  };

  const content = renderBody();

  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="hc-accent inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.login.backToHome}</span>
        </Link>

        <h1 className="hc-text mt-4 text-2xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-3xl">
          {content.title}
        </h1>
        <p className="hc-muted mt-2 text-sm leading-relaxed text-[#4A5B70]">{content.lead}</p>

        <div className="hc-card mt-6 rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
          {'points' in content && content.points ? (
            <ul className="space-y-3">
              {content.points.map((pt) => (
                <li
                  key={pt}
                  className="hc-muted flex items-start gap-2.5 text-sm leading-relaxed text-[#334155]"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]"
                    aria-hidden="true"
                  />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          ) : null}

          {'links' in content && content.links ? (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {content.links.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="hc-text flex min-h-[42px] items-center justify-between rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm font-medium text-[#0B1F3A] transition-colors hover:border-[#0F766E] hover:bg-[#E6F4F1]"
                  >
                    <span>{item.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#0F766E]" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    </PublicLayout>
  );
}
