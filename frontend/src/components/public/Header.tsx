import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Menu, PenLine, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANDING_COPY } from '../../i18n/landingCopy';
import { AccessibilityControls } from './AccessibilityControls';
import { BrandEmblem } from './BrandEmblem';
import { LanguageSelector } from './LanguageSelector';

export function Header() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language];
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: copy.nav.home, to: '/', hash: '' },
    { label: copy.nav.about, to: '/', hash: 'about' },
    { label: copy.nav.services, to: '/', hash: 'services' },
    { label: copy.nav.howItWorks, to: '/', hash: 'how-it-works' },
    { label: copy.nav.categories, to: '/', hash: 'categories' },
    { label: copy.nav.faqs, to: '/', hash: 'faqs' },
    { label: copy.nav.contact, to: '/', hash: 'contact' },
  ];

  const handleNavClick = (to: string, hash: string) => {
    setMobileMenuOpen(false);
    if (!hash) {
      if (location.pathname === '/') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate(to);
      }
      return;
    }

    if (location.pathname === '/') {
      const target = document.getElementById(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `/#${hash}`);
        return;
      }
    }
    navigate(`/#${hash}`);
  };

  return (
    <header className="sticky top-0 z-40 w-full shadow-xs">
      {/* Top Utility Bar — Deep Navy */}
      <div className="hc-navy-band bg-[#0B1F3A] text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs font-medium text-[#E2E8F0]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
            <span>{copy.prototypeBadge}</span>
          </div>

          <div className="flex items-center gap-2">
            <AccessibilityControls variant="toolbar" />
            <LanguageSelector variant="dropdown" idSuffix="topbar" />
          </div>
        </div>
      </div>

      {/* Main Navigation Header */}
      <div className="hc-surface border-b border-[#D5DCE4] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link
            to="/"
            onClick={() => handleNavClick('/', '')}
            className="flex min-w-0 shrink-0 items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg"
          >
            <BrandEmblem className="h-9 w-9 shrink-0 sm:h-10 sm:w-10" />
            <div className="min-w-0">
              <p className="hc-text truncate text-base font-extrabold tracking-tight text-[#0B1F3A] sm:text-lg leading-tight">
                MASTERmind <span className="hc-accent text-[#0F766E]">AI</span>
              </p>
              <p className="hc-muted hidden truncate text-[11px] font-medium text-[#4A5B70] sm:block">
                {copy.tagline}
              </p>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav
            aria-label={copy.nav.mobilePrimary}
            className="hidden items-center gap-1 xl:flex"
          >
            {navItems.map((item) => {
              const isHomeActive = !item.hash && location.pathname === '/' && !location.hash;
              const isHashActive = Boolean(item.hash) && location.hash === `#${item.hash}`;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNavClick(item.to, item.hash)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-2 text-xs font-semibold transition-colors ${
                    isHomeActive || isHashActive
                      ? 'hc-nav-active bg-[#E6F4F1] text-[#0F766E]'
                      : 'hc-text text-[#1E293B] hover:bg-[#F1F4F7] hover:text-[#0B1F3A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right CTAs + Mobile Hamburger */}
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/login"
              className="hc-btn-secondary hidden items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0B1F3A]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] transition-colors hover:border-[#0B1F3A] hover:bg-[#F1F4F7] sm:inline-flex"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.nav.login}</span>
            </Link>

            <Link
              to="/submit"
              className="hc-btn-primary hidden items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0D5F59] md:inline-flex"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copy.nav.registerGrievance}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-nav"
              aria-label={mobileMenuOpen ? copy.nav.menuClose : copy.nav.menuOpen}
              className="hc-btn-secondary inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D5DCE4] bg-white text-[#0B1F3A] transition-colors hover:bg-[#F1F4F7] xl:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Tablet/Mobile Slide-down Drawer */}
        {mobileMenuOpen ? (
          <nav
            id="public-mobile-nav"
            aria-label={copy.nav.mobilePrimary}
            className="hc-surface border-t border-[#D5DCE4] bg-white px-4 py-4 shadow-lg xl:hidden"
          >
            <div className="mx-auto max-w-7xl space-y-1">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {navItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleNavClick(item.to, item.hash)}
                    className="hc-text flex min-h-[44px] w-full items-center rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#162438] transition-colors hover:bg-[#F1F4F7] hover:text-[#0F766E]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex flex-col gap-2 border-t border-[#E2E8F0] pt-3 sm:flex-row">
                <Link
                  to="/submit"
                  onClick={() => setMobileMenuOpen(false)}
                  className="hc-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D5F59]"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.nav.registerGrievance}</span>
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="hc-btn-secondary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#0B1F3A]/30 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] transition-colors hover:bg-[#F1F4F7]"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>{copy.nav.login}</span>
                </Link>
              </div>
            </div>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
