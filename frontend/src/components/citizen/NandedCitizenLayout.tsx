import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  FileText,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquareHeart,
  PlusCircle,
  SearchCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_CITIZEN_COPY } from '../../i18n/nandedCitizenCopy';
import { AccessibilityControls } from '../public/AccessibilityControls';
import { BrandEmblem } from '../public/BrandEmblem';
import { LanguageSelector } from '../public/LanguageSelector';

/**
 * Brand-new Nanded-inspired Citizen Portal Shell.
 * Palette: Godavari deep river-blue (#0F354D), calm teal (#0E7478),
 * warm neutral sandstone canvas (#F8F7F4), crisp stone borders (#DDE3E6).
 * Strictly Citizen-facing navigation only.
 */
export function NandedCitizenLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { language } = useLanguage();
  const copy = NANDED_CITIZEN_COPY[language];
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);

  useEffect(() => {
    if (!sessionModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSessionModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionModalOpen]);

  const navItems = [
    { to: '/citizen', label: copy.nav.dashboard, icon: Home, end: true },
    { to: '/citizen/submit', label: copy.nav.submit, icon: PlusCircle, end: false },
    { to: '/citizen/complaints', label: copy.nav.myComplaints, icon: FileText, end: false },
    { to: '/citizen/track', label: copy.nav.track, icon: SearchCheck, end: false },
    { to: '/citizen/notifications', label: copy.nav.notifications, icon: Bell, end: false },
    { to: '/citizen/feedback', label: copy.nav.feedbackAppeals, icon: MessageSquareHeart, end: false },
    { to: '/citizen/help', label: copy.nav.help, icon: HelpCircle, end: false },
  ];

  const handleLogout = () => {
    navigate('/', { replace: true });
    logout();
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? 'hc-nav-active bg-[#EAF4F5] text-[#0E7478]'
        : 'hc-text text-[#334A59] hover:bg-[#F1F5F6] hover:text-[#0F354D]'
    }`;

  return (
    <div className="hc-surface flex min-h-screen flex-col bg-[#F8F7F4] text-[#1A2B36]">
      <a
        href="#nanded-citizen-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0F354D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {copy.nav.skipToContent}
      </a>

      {/* Top River-Blue Utility Bar */}
      <div className="hc-navy-band bg-[#0F354D] text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-medium text-[#E2EEF2]">
            <span className="h-2 w-2 rounded-full bg-[#5EEAD4]" aria-hidden="true" />
            <span>{copy.portalSublabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <AccessibilityControls variant="toolbar" />
            <LanguageSelector variant="dropdown" idSuffix="nanded-cit" />
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Desktop Sidebar */}
        <aside
          aria-label={copy.portalSublabel}
          className="hc-surface hidden w-64 shrink-0 flex-col border-r border-[#DDE3E6] bg-white lg:flex"
        >
          {/* Brand + Subtle Godavari Wave Motif */}
          <div className="relative overflow-hidden border-b border-[#E7ECEE] px-5 py-5">
            <Link to="/citizen" className="relative z-10 flex items-center gap-2.5">
              <BrandEmblem className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="hc-text truncate text-base font-extrabold tracking-tight text-[#0F354D]">
                  MASTERmind <span className="hc-accent text-[#0E7478]">AI</span>
                </p>
                <p className="hc-muted truncate text-[11px] font-medium text-[#556977]">
                  {copy.portalSublabel}
                </p>
              </div>
            </Link>
            {/* Subtle river-flow SVG curve */}
            <svg
              aria-hidden="true"
              viewBox="0 0 260 22"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-4 w-full text-[#EAF4F5]"
              preserveAspectRatio="none"
            >
              <path
                d="M0 12 Q65 0 130 12 T260 12 L260 22 L0 22 Z"
                fill="currentColor"
              />
            </svg>
          </div>

          {/* 7 Citizen Navigation Links */}
          <nav aria-label="Citizen portal navigation" className="flex-1 space-y-1 px-3 py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Bottom Utility Actions */}
          <div className="space-y-1 border-t border-[#E7ECEE] px-3 py-4">
            <button
              type="button"
              onClick={() => setSessionModalOpen(true)}
              className="hc-muted flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-[#556977] transition-colors hover:bg-[#F1F5F6] hover:text-[#0F354D]"
            >
              <UserCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.nav.sessionInfo}</span>
            </button>
            <Link
              to="/"
              className="hc-muted flex min-h-[40px] items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#556977] transition-colors hover:bg-[#F1F5F6] hover:text-[#0F354D]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.nav.backToLanding}</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{copy.nav.logout}</span>
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="hc-surface flex items-center justify-between border-b border-[#DDE3E6] bg-white px-4 py-3 lg:hidden">
            <Link to="/citizen" className="flex items-center gap-2">
              <BrandEmblem className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <p className="hc-text truncate text-sm font-extrabold text-[#0F354D]">
                  MASTERmind <span className="hc-accent text-[#0E7478]">AI</span>
                </p>
                <p className="hc-muted truncate text-[10px] font-medium text-[#556977]">
                  {copy.portalSublabel}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? copy.nav.closeMenu : copy.nav.openMenu}
              className="hc-btn-secondary inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#CBD6DC] bg-white text-[#0F354D]"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </header>

          {/* Mobile Drawer */}
          {mobileMenuOpen ? (
            <nav
              aria-label="Mobile citizen navigation"
              className="hc-surface space-y-1 border-b border-[#DDE3E6] bg-white px-4 py-3 shadow-sm lg:hidden"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={navLinkClass}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <div className="mt-2 space-y-1 border-t border-[#E7ECEE] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setSessionModalOpen(true);
                  }}
                  className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-[#556977]"
                >
                  <UserCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{copy.nav.sessionInfo}</span>
                </button>
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[40px] items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#556977]"
                >
                  <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{copy.nav.backToLanding}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-rose-700"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{copy.nav.logout}</span>
                </button>
              </div>
            </nav>
          ) : null}

          <main
            id="nanded-citizen-main"
            className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-10 lg:py-8 lg:pb-12"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Compact Mobile Bottom Bar */}
      <nav
        aria-label="Quick citizen navigation"
        className="hc-surface fixed inset-x-0 bottom-0 z-30 border-t border-[#DDE3E6] bg-white/95 backdrop-blur-sm lg:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { to: '/citizen', label: language === 'mr' ? 'मुख्यपृष्ठ' : language === 'hi' ? 'होम' : 'Home', icon: Home, end: true },
            { to: '/citizen/submit', label: language === 'mr' ? 'नोंदवा' : language === 'hi' ? 'दर्ज करें' : 'Submit', icon: PlusCircle, end: false },
            { to: '/citizen/complaints', label: language === 'mr' ? 'तक्रारी' : language === 'hi' ? 'शिकायतें' : 'Complaints', icon: FileText, end: false },
            { to: '/citizen/track', label: language === 'mr' ? 'स्थिती' : language === 'hi' ? 'ट्रैक' : 'Track', icon: SearchCheck, end: false },
            { to: '/citizen/notifications', label: language === 'mr' ? 'सूचना' : language === 'hi' ? 'सूचनाएं' : 'Alerts', icon: Bell, end: false },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-semibold transition-colors ${
                    isActive ? 'hc-accent text-[#0E7478]' : 'hc-muted text-[#556977]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Session Info Dialog */}
      {sessionModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="citizen-session-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F354D]/60 px-4 backdrop-blur-xs"
        >
          <div className="hc-card w-full max-w-md rounded-2xl border border-[#CBD6DC] bg-white p-6 shadow-xl">
            <h2
              id="citizen-session-dialog-title"
              className="hc-text text-base font-bold text-[#0F354D]"
            >
              {copy.sessionModal.title}
            </h2>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="rounded-lg border border-[#E7ECEE] bg-[#F8FAFB] p-3">
                <dt className="hc-muted font-medium text-[#556977]">{copy.sessionModal.roleLabel}</dt>
                <dd className="hc-text mt-0.5 font-bold text-[#0F354D]">{user?.role ?? 'CITIZEN'}</dd>
              </div>
              <div className="rounded-lg border border-[#E7ECEE] bg-[#F8FAFB] p-3">
                <dt className="hc-muted font-medium text-[#556977]">{copy.sessionModal.sessionIdLabel}</dt>
                <dd className="hc-text mt-0.5 break-all font-mono font-semibold text-[#0E7478]">
                  {user?.sessionId ?? '—'}
                </dd>
              </div>
            </dl>
            <p className="hc-muted mt-3 text-xs leading-relaxed text-[#556977]">
              {copy.sessionModal.scopeNote}
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setSessionModalOpen(false)}
                className="hc-btn-primary min-h-[40px] rounded-xl bg-[#0E7478] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B5D60]"
              >
                {copy.sessionModal.closeBtn}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
