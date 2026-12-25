import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  FilePlus2,
  Globe,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  SearchCheck,
  ShieldCheck,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  getAnyCachedStaffSession,
  getBackendAuthMode,
  logoutStaffAccount,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
  type StoredStaffSession,
} from '../../services/apiClient';
import type { BackendAuthMode, StaffRole, SupportedLanguage } from '../../types/grievance';
import { StaffLoginModal } from '../auth/StaffLoginModal';
import { MastermindLogo } from '../common/BrandLogo';
import { DemoNoticeBanner } from '../common/StatusBadges';
import { CelestialSkyOverlay, DiamondStar } from '../common/CelestialDecor';

export function AppShell({ children }: { children: ReactNode }) {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState<BackendAuthMode>('unknown');
  const [staffSession, setStaffSession] = useState<StoredStaffSession | null>(() =>
    getAnyCachedStaffSession()
  );
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [requestedRole, setRequestedRole] = useState<StaffRole>('OFFICER');

  useEffect(() => {
    let active = true;
    void getBackendAuthMode().then((mode) => {
      if (active) setAuthMode(mode);
    });

    const onAuthRequired = (event: Event) => {
      const detail = (event as CustomEvent<{ role?: StaffRole }>).detail;
      if (detail?.role) setRequestedRole(detail.role);
      setLoginModalOpen(true);
    };
    const onAuthChanged = () => {
      setStaffSession(getAnyCachedStaffSession());
    };

    window.addEventListener(STAFF_AUTH_REQUIRED_EVENT, onAuthRequired);
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      active = false;
      window.removeEventListener(STAFF_AUTH_REQUIRED_EVENT, onAuthRequired);
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, []);

  const citizenLinks = [
    { to: '/', label: t.nav.citizenIntake, icon: FilePlus2 },
    { to: '/track', label: t.nav.trackComplaint, icon: SearchCheck },
  ];

  const adminLinks = [
    { to: '/officer', label: t.nav.officerConsole, icon: UserCheck },
    { to: '/supervisor', label: t.nav.supervisorConsole, icon: Activity },
    { to: '/reviewer', label: t.nav.reviewerQueue, icon: ShieldCheck },
  ];

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-150 ${
      isActive
        ? 'border border-[#A78BFA]/50 bg-[#171B3D] text-[#F5F3FF] shadow-xs dark:border-[#A78BFA]/55 dark:bg-gradient-to-r dark:from-[#262B5C] dark:to-[#171B3D] dark:text-[#F5F3FF]'
        : 'border border-transparent text-[#171B3D]/80 hover:border-[#818CF8]/25 hover:bg-[#171B3D]/5 hover:text-[#0B1026] dark:text-[#D8DCEB]/85 dark:hover:border-[#A78BFA]/25 dark:hover:bg-[#171B3D]/70 dark:hover:text-[#F5F3FF]'
    }`;

  return (
    <div className="relative min-h-screen flex flex-col text-[#0B1026] dark:text-[#F5F3FF]">
      <CelestialSkyOverlay />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-[#A78BFA] focus:bg-[#0B1026] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#F5F3FF]"
      >
        {t.nav.skipToContent}
      </a>

      <header className="sticky top-0 z-30 border-b border-[#818CF8]/25 bg-[#F5F3FF]/90 backdrop-blur-md dark:border-[#A78BFA]/20 dark:bg-[#0B1026]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="group flex items-center gap-3.5">
            <MastermindLogo className="h-11 w-11 shrink-0 transition-transform duration-200 group-hover:scale-105" />
            <div>
              <div className="flex items-center gap-2.5">
                <span className="mm-brand-gradient font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] text-lg font-extrabold tracking-tight sm:text-xl">
                  {t.brand.name}
                </span>
                <span className="hidden items-center gap-1 rounded-full border border-[#818CF8]/40 bg-[#171B3D]/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#171B3D] sm:inline-flex dark:border-[#A78BFA]/40 dark:bg-[#171B3D] dark:text-[#A78BFA]">
                  <DiamondStar className="h-2.5 w-2.5 text-[#818CF8] dark:text-[#A78BFA]" />
                  HackFusion 4.0
                </span>
              </div>
              <p className="hidden text-xs text-[#171B3D]/70 sm:block dark:text-[#D8DCEB]/75">
                {t.brand.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Persistent Marathi / Hindi / English Language Selector */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[#818CF8]/35 bg-white/90 px-2.5 py-1.5 transition-colors hover:border-[#A78BFA] dark:border-[#A78BFA]/30 dark:bg-[#171B3D]/90">
              <Globe className="h-4 w-4 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
              <label htmlFor="language-selector" className="sr-only">
                {t.nav.languageLabel}
              </label>
              <select
                id="language-selector"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs font-semibold text-[#0B1026] focus:outline-none dark:text-[#F5F3FF]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option
                    key={opt.code}
                    value={opt.code}
                    className="bg-[#F5F3FF] text-[#0B1026] dark:bg-[#171B3D] dark:text-[#F5F3FF]"
                  >
                    {opt.nativeLabel} ({opt.englishLabel})
                  </option>
                ))}
              </select>
            </div>

            {staffSession ? (
              <div className="hidden items-center gap-1.5 rounded-lg border border-[#A78BFA]/40 bg-[#171B3D]/5 px-2.5 py-1 text-xs font-medium text-[#0B1026] sm:inline-flex dark:bg-[#171B3D]/90 dark:text-[#F5F3FF]">
                <span className="truncate max-w-[140px]">
                  {t.auth.signedInBadgePrefix} {staffSession.actorId}
                </span>
                <button
                  type="button"
                  onClick={() => logoutStaffAccount()}
                  title={t.auth.signOutBtn}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#A78BFA]/20 dark:text-[#A78BFA]"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  <span>{t.auth.signOutBtn}</span>
                </button>
              </div>
            ) : authMode === 'production' ||
              location.pathname.startsWith('/officer') ||
              location.pathname.startsWith('/supervisor') ||
              location.pathname.startsWith('/reviewer') ? (
              <button
                type="button"
                onClick={() => {
                  const defaultRole: StaffRole = location.pathname.startsWith('/supervisor')
                    ? 'SUPERVISOR'
                    : location.pathname.startsWith('/reviewer')
                      ? 'HUMAN_REVIEWER'
                      : 'OFFICER';
                  setRequestedRole(defaultRole);
                  setLoginModalOpen(true);
                }}
                className="hidden items-center gap-1.5 rounded-lg border border-[#818CF8]/35 bg-white/90 px-2.5 py-1.5 text-xs font-semibold text-[#171B3D] transition-all hover:border-[#A78BFA] sm:inline-flex dark:border-[#A78BFA]/30 dark:bg-[#171B3D]/90 dark:text-[#F5F3FF]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#818CF8] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>{t.auth.staffSignInBtn}</span>
              </button>
            ) : null}

            {/* Midnight Dark / Light Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? t.nav.themeToDark : t.nav.themeToLight}
              title={theme === 'light' ? t.nav.themeToDark : t.nav.themeToLight}
              className="group inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#818CF8]/35 bg-white/90 text-[#171B3D] transition-all duration-150 hover:border-[#A78BFA] hover:bg-[#F5F3FF] dark:border-[#A78BFA]/30 dark:bg-[#171B3D]/90 dark:text-[#D8DCEB] dark:hover:border-[#A78BFA] dark:hover:text-[#F5F3FF]"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4 transition-transform duration-200 group-hover:-rotate-12" />
              ) : (
                <Sun className="h-4 w-4 text-[#A78BFA] transition-transform duration-200 group-hover:rotate-45" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#818CF8]/35 bg-white/90 text-[#171B3D] lg:hidden dark:border-[#A78BFA]/30 dark:bg-[#171B3D]/90 dark:text-[#D8DCEB]"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden border-t border-[#818CF8]/20 bg-[#ECEFF9]/80 lg:block dark:border-[#A78BFA]/15 dark:bg-[#101533]/90"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2 sm:px-6 lg:px-8">
            <div className="flex items-center gap-1.5">
              <span className="mr-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#171B3D]/60 dark:text-[#A78BFA]/85">
                <DiamondStar className="h-2.5 w-2.5" />
                {t.nav.portalGroupCitizen}
              </span>
              {citizenLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="mr-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#171B3D]/60 dark:text-[#A78BFA]/85">
                <DiamondStar className="h-2.5 w-2.5" />
                {t.nav.portalGroupAdmin}
              </span>
              {adminLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} className={navLinkClass}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </nav>

        {/* Mobile Navigation */}
        {mobileMenuOpen ? (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[#818CF8]/20 bg-[#F5F3FF] px-4 py-3 lg:hidden dark:border-[#A78BFA]/20 dark:bg-[#0B1026]"
          >
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#171B3D]/60 dark:text-[#A78BFA]">
              {t.nav.portalGroupCitizen}
            </p>
            <div className="mb-3 flex flex-col gap-1">
              {citizenLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={navLinkClass}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>

            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#171B3D]/60 dark:text-[#A78BFA]">
              {t.nav.portalGroupAdmin}
            </p>
            <div className="flex flex-col gap-1">
              {adminLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={navLinkClass}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
        <DemoNoticeBanner />
        <div key={location.pathname} className="mm-page-enter">
          {children}
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#818CF8]/25 bg-[#F5F3FF]/90 py-4 text-xs text-[#171B3D]/75 dark:border-[#A78BFA]/15 dark:bg-[#0B1026]/92 dark:text-[#D8DCEB]/75">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <MastermindLogo className="h-6 w-6 shrink-0" />
            <span className="font-semibold">
              {t.brand.name} · {t.brand.subtitle}
            </span>
            <DiamondStar className="h-2.5 w-2.5 text-[#818CF8]/75 dark:text-[#A78BFA]/75" />
          </div>
          <span>{t.banners.simulatedChannelNote}</span>
        </div>
      </footer>

      <StaffLoginModal
        isOpen={loginModalOpen}
        defaultRole={requestedRole}
        onClose={() => setLoginModalOpen(false)}
      />
    </div>
  );
}
