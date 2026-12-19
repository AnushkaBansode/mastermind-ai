import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FileText,
  HelpCircle,
  Info,
  LogIn,
  Search,
  UserCircle2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LANDING_COPY } from '../i18n/landingCopy';
import { getAuthenticatedActor, getCachedCitizenAuth } from '../services/apiClient';
import type { ActorIdentity } from '../types/grievance';
import { PublicLayout } from '../components/public/PublicLayout';

export function CitizenPortalPage() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].citizenPortal;
  const landing = LANDING_COPY[language];

  const [verifiedActor, setVerifiedActor] = useState<ActorIdentity | null>(null);
  const cached = getCachedCitizenAuth();

  useEffect(() => {
    let active = true;
    void getAuthenticatedActor('CITIZEN').then((actor) => {
      if (active) setVerifiedActor(actor);
    });
    return () => {
      active = false;
    };
  }, []);

  const actions = [
    {
      to: '/submit',
      title: landing.services.items[0].title,
      desc: landing.services.items[0].description,
      icon: FileText,
    },
    {
      to: '/track',
      title: landing.services.items[1].title,
      desc: landing.services.items[1].description,
      icon: Search,
    },
    {
      to: '/help',
      title: landing.services.items[4].title,
      desc: landing.services.items[4].description,
      icon: HelpCircle,
    },
  ];

  return (
    <PublicLayout>
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-3xl">
          {copy.pageTitle}
        </h1>
        <p className="hc-muted mt-1.5 text-sm text-[#4A5B70]">{copy.pageSubtitle}</p>

        <div className="hc-card mt-6 rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0F766E]">
                <UserCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="hc-text text-sm font-bold text-[#0B1F3A]">
                  {copy.sessionCardTitle}
                </h2>
                <p className="hc-text mt-0.5 text-xs font-semibold text-[#0F766E]">
                  {verifiedActor || cached ? copy.sessionActive : copy.sessionInactive}
                </p>
                {verifiedActor?.session_id || cached?.sessionId ? (
                  <p className="hc-muted mt-0.5 font-mono text-[11px] text-[#4A5B70]">
                    {verifiedActor?.session_id ?? cached?.sessionId}
                  </p>
                ) : null}
              </div>
            </div>

            {!verifiedActor && !cached ? (
              <Link
                to="/login"
                className="hc-btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D5F59]"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.sessionStartCta}</span>
              </Link>
            ) : null}
          </div>

          <div className="hc-surface-alt mt-4 flex items-start gap-2 rounded-lg border border-[#CBD5E1] bg-[#F1F4F7] p-3 text-xs text-[#334155]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" aria-hidden="true" />
            <p className="hc-muted leading-relaxed">{copy.sessionScopeNote}</p>
          </div>
        </div>

        <h2 className="hc-text mt-8 text-lg font-bold text-[#0B1F3A]">{copy.actionsTitle}</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="hc-card group flex flex-col rounded-xl border border-[#D5DCE4] bg-white p-5 shadow-xs transition-colors hover:border-[#0F766E]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E6F4F1] text-[#0F766E]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="hc-text mt-3 text-sm font-bold text-[#0B1F3A] group-hover:text-[#0F766E]">
                  {item.title}
                </h3>
                <p className="hc-muted mt-1 flex-1 text-xs leading-relaxed text-[#4A5B70]">
                  {item.desc}
                </p>
                <span className="hc-accent mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E]">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </PublicLayout>
  );
}
