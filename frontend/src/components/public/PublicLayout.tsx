import type { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle, Home, LayoutGrid, LogIn, Wrench } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';
import { Footer } from './Footer';
import { Header } from './Header';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language];
  const location = useLocation();
  const navigate = useNavigate();

  const jumpToSection = (hash: string) => {
    if (location.pathname === '/') {
      if (!hash) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    navigate(hash ? `/#${hash}` : '/');
  };

  return (
    <div className="hc-surface flex min-h-screen flex-col bg-[#FAFAF8] text-[#162438]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0B1F3A] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {copy.skipToContent}
      </a>

      <Header />

      <main id="main-content" className="flex-1 pb-16 md:pb-0">
        {children}
      </main>

      <div className="pb-16 md:pb-0">
        <Footer />
      </div>

      {/* Mobile Quick Navigation Bar (mirrors mobile mockup layout) */}
      <nav
        aria-label="Mobile quick navigation"
        className="hc-surface fixed inset-x-0 bottom-0 z-30 border-t border-[#D5DCE4] bg-white/95 backdrop-blur-sm md:hidden"
      >
        <div className="grid grid-cols-5">
          <button
            type="button"
            onClick={() => jumpToSection('')}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              location.pathname === '/' && !location.hash
                ? 'hc-accent text-[#0F766E]'
                : 'hc-muted text-[#4A5B70]'
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.bottomHome}</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToSection('services')}
            className="hc-muted flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#4A5B70] transition-colors hover:text-[#0F766E]"
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.bottomServices}</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToSection('categories')}
            className="hc-muted flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#4A5B70] transition-colors hover:text-[#0F766E]"
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.bottomCategories}</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToSection('faqs')}
            className="hc-muted flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[#4A5B70] transition-colors hover:text-[#0F766E]"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.bottomFaq}</span>
          </button>

          <Link
            to="/login"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              location.pathname === '/login'
                ? 'hc-accent text-[#0F766E]'
                : 'hc-muted text-[#4A5B70]'
            }`}
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{copy.nav.bottomLogin}</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
