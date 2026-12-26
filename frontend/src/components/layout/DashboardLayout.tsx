import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  ClipboardList,
  FilePlus2,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  SearchCheck,
  Shield,
  ShieldAlert,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import {
  canRoleAccessPortal,
  getBackendAuthMode,
  getCitizenSessionDisplay,
  getExplicitStaffSession,
  hasActiveCitizenSession,
  isDemoPreviewEnabled,
  logoutAllSessions,
  restoreStaffSessionFromBackend,
  STAFF_AUTH_CHANGED_EVENT,
  STAFF_AUTH_REQUIRED_EVENT,
  type StoredStaffSession,
} from '../../services/apiClient';
import type { ActorType, BackendAuthMode, PortalId, StaffRole, SupportedLanguage } from '../../types/grievance';
import { StaffLoginModal } from '../auth/StaffLoginModal';
import { CelestialSkyOverlay } from '../common/CelestialDecor';
import { MastermindBrandLockup, MastermindLogo } from '../common/BrandLogo';
import { NotificationCenter } from '../ui/NotificationCenter';
import { PortalErrorBoundary } from '../ui/PortalErrorBoundary';

interface NavEntry {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

interface DashboardLayoutProps {
  portal: PortalId;
  children?: ReactNode;
}

const PORTAL_HOME: Record<PortalId, string> = {
  citizen: '/citizen/dashboard',
  officer: '/officer/dashboard',
  department: '/department/dashboard',
  'human-review': '/human-review/dashboard',
  admin: '/admin/dashboard',
};

const PORTAL_DEFAULT_ROLE: Record<PortalId, ActorType> = {
  citizen: 'CITIZEN',
  officer: 'OFFICER',
  department: 'OFFICER',
  'human-review': 'HUMAN_REVIEWER',
  admin: 'SUPERVISOR',
};

export function DashboardLayout({ portal, children }: DashboardLayoutProps) {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authMode, setAuthMode] = useState<BackendAuthMode>('unknown');
  const [staffSession, setStaffSession] = useState<StoredStaffSession | null>(() =>
    getExplicitStaffSession()
  );
  const [citizenAuthed, setCitizenAuthed] = useState<boolean>(() => hasActiveCitizenSession());
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginRole, setLoginRole] = useState<StaffRole>('OFFICER');

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    void getBackendAuthMode().then((mode) => {
      if (active) setAuthMode(mode);
    });
    if (portal !== 'citizen' && getExplicitStaffSession()) {
      void restoreStaffSessionFromBackend();
    }

    const onAuthRequired = (event: Event) => {
      const detail = (event as CustomEvent<{ role?: StaffRole }>).detail;
      if (detail?.role) setLoginRole(detail.role);
      setLoginOpen(true);
    };
    const onAuthChanged = () => {
      setStaffSession(getExplicitStaffSession());
      setCitizenAuthed(hasActiveCitizenSession());
    };

    window.addEventListener(STAFF_AUTH_REQUIRED_EVENT, onAuthRequired);
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      active = false;
      window.removeEventListener(STAFF_AUTH_REQUIRED_EVENT, onAuthRequired);
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, []);

  const handleSignOut = () => {
    logoutAllSessions();
    navigate('/', { replace: true });
  };

  const portalMeta = useMemo(() => {
    switch (portal) {
      case 'citizen':
        return t.portals.citizen;
      case 'officer':
        return t.portals.officer;
      case 'department':
        return t.portals.department;
      case 'human-review':
        return t.portals.humanReview;
      case 'admin':
        return t.portals.admin;
    }
  }, [portal, t]);

  const navItems: NavEntry[] = useMemo(() => {
    switch (portal) {
      case 'citizen':
        return [
          {
            to: '/citizen/dashboard',
            label: t.portals.citizen.nav.dashboard,
            icon: <LayoutDashboard className="h-4 w-4" />,
            end: true,
          },
          {
            to: '/citizen/register-grievance',
            label: t.portals.citizen.nav.register,
            icon: <FilePlus2 className="h-4 w-4" />,
          },
          {
            to: '/citizen/track-grievance',
            label: t.portals.citizen.nav.track,
            icon: <SearchCheck className="h-4 w-4" />,
          },
          {
            to: '/citizen/grievance-history',
            label: t.portals.citizen.nav.history,
            icon: <History className="h-4 w-4" />,
          },
        ];
      case 'officer':
        return [
          {
            to: '/officer/dashboard',
            label: t.portals.officer.nav.dashboard,
            icon: <LayoutDashboard className="h-4 w-4" />,
            end: true,
          },
          {
            to: '/officer/assigned-grievances',
            label: t.portals.officer.nav.assigned,
            icon: <ClipboardList className="h-4 w-4" />,
          },
        ];
      case 'department':
        return [
          {
            to: '/department/dashboard',
            label: t.portals.department.nav.dashboard,
            icon: <LayoutDashboard className="h-4 w-4" />,
            end: true,
          },
          {
            to: '/department/department-analytics',
            label: t.portals.department.nav.analytics,
            icon: <BarChart3 className="h-4 w-4" />,
          },
          {
            to: '/department/officer-performance',
            label: t.portals.department.nav.performance,
            icon: <Users className="h-4 w-4" />,
          },
        ];
      case 'human-review':
        return [
          {
            to: '/human-review/dashboard',
            label: t.portals.humanReview.nav.dashboard,
            icon: <UserCheck className="h-4 w-4" />,
            end: true,
          },
          {
            to: '/human-review/sensitive-cases',
            label: t.portals.humanReview.nav.sensitive,
            icon: <ShieldAlert className="h-4 w-4" />,
          },
        ];
      case 'admin':
        return [
          {
            to: '/admin/dashboard',
            label: t.portals.admin.nav.dashboard,
            icon: <LayoutDashboard className="h-4 w-4" />,
            end: true,
          },
          {
            to: '/admin/departments',
            label: t.portals.admin.nav.departments,
            icon: <Building2 className="h-4 w-4" />,
          },
          {
            to: '/admin/analytics',
            label: t.portals.admin.nav.analytics,
            icon: <BarChart3 className="h-4 w-4" />,
          },
          {
            to: '/admin/escalations',
            label: t.portals.admin.nav.escalations,
            icon: <Activity className="h-4 w-4" />,
          },
          {
            to: '/admin/audit-logs',
            label: t.portals.admin.nav.auditLogs,
            icon: <Scale className="h-4 w-4" />,
          },
        ];
    }
  }, [portal, t]);

  const allSwitchItems: Array<{ id: PortalId; label: string; to: string; icon: ReactNode }> = [
    { id: 'citizen', label: t.portals.citizen.shortName, to: PORTAL_HOME.citizen, icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'officer', label: t.portals.officer.shortName, to: PORTAL_HOME.officer, icon: <Briefcase className="h-3.5 w-3.5" /> },
    { id: 'department', label: t.portals.department.shortName, to: PORTAL_HOME.department, icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'human-review', label: t.portals.humanReview.shortName, to: PORTAL_HOME['human-review'], icon: <UserCheck className="h-3.5 w-3.5" /> },
    { id: 'admin', label: t.portals.admin.shortName, to: PORTAL_HOME.admin, icon: <Shield className="h-3.5 w-3.5" /> },
  ];
  const portalSwitchItems = allSwitchItems.filter((item) =>
    canRoleAccessPortal(staffSession, item.id, citizenAuthed)
  );

  const effectiveNotifRole: ActorType =
    portal === 'citizen' ? 'CITIZEN' : staffSession?.role ?? PORTAL_DEFAULT_ROLE[portal];

  const backendOnline = authMode === 'development' || authMode === 'production';

  const sidebarContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="space-y-4">
        {/* Brand mark */}
        <div className="flex items-center justify-between gap-2 px-1">
          <Link to="/" className="flex items-center min-w-0">
            <MastermindBrandLockup
              brandName={t.brand.name}
              subtitle={portalMeta.shortName}
              size="xs"
              showSubtitle
              hideText={collapsed && !isDrawer}
            />
          </Link>
          {isDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t.ui.closeBtn}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 dark:text-[#D8DCEB] dark:hover:bg-violet-500/15"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? t.shell.expandSidebar : t.shell.collapseSidebar}
              className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 dark:text-[#D8DCEB]/75 dark:hover:bg-violet-500/15"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Active portal navigation */}
        <nav aria-label={portalMeta.name} className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border border-indigo-300 bg-indigo-600 text-white shadow-sm dark:border-violet-300/40 dark:bg-gradient-to-r dark:from-[#818CF8]/30 dark:to-[#A78BFA]/25 dark:text-[#F5F3FF]'
                    : 'text-slate-700 hover:bg-indigo-50/90 dark:text-[#D8DCEB]/85 dark:hover:bg-violet-500/15 dark:hover:text-[#F5F3FF]'
                }`
              }
            >
              <span className="shrink-0">{item.icon}</span>
              {(!collapsed || isDrawer) && <span className="truncate">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Portal Switcher */}
        <div className="border-t border-indigo-200/70 pt-3 dark:border-violet-400/20">
          {(!collapsed || isDrawer) && (
            <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-[#D8DCEB]/60">
              {t.shell.portalSwitcher}
            </p>
          )}
          <div className="space-y-1">
            {portalSwitchItems.map((p) => {
              const active = p.id === portal;
              return (
                <Link
                  key={p.id}
                  to={p.to}
                  title={p.label}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition ${
                    active
                      ? 'bg-indigo-100/80 font-semibold text-indigo-800 dark:bg-violet-500/20 dark:text-violet-200'
                      : 'text-slate-600 hover:bg-indigo-50/80 dark:text-[#D8DCEB]/75 dark:hover:bg-violet-500/10'
                  }`}
                >
                  <span className="shrink-0">{p.icon}</span>
                  {(!collapsed || isDrawer) && <span className="truncate">{p.label}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Sidebar footer: status + staff session controls */}
      <div className="space-y-2 border-t border-indigo-200/70 pt-3 dark:border-violet-400/20">
        {(!collapsed || isDrawer) && (
          <div className="midnights-subcard rounded-xl px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1026] dark:text-[#F5F3FF]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendOnline
                      ? 'bg-emerald-500'
                      : isDemoPreviewEnabled()
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                />
                {backendOnline ? t.shell.backendConnected : t.shell.backendPreview}
              </span>
              {authMode !== 'unknown' && (
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-800 dark:bg-violet-500/20 dark:text-violet-200">
                  {authMode}
                </span>
              )}
            </div>
            <p className="mt-1 text-[10px] text-slate-500 dark:text-[#D8DCEB]/65">
              {t.shell.roleScopeNote}
            </p>
          </div>
        )}

        {(!collapsed || isDrawer) && (
          <div className="space-y-1.5">
            {staffSession ? (
              <div className="midnights-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-emerald-700 dark:text-emerald-300">
                    {t.auth.signedInBadgePrefix} {staffSession.actorId}
                  </p>
                  <p className="truncate text-[10px] text-slate-600 dark:text-[#D8DCEB]/75">
                    {t.auth.roleLabels[staffSession.role]}
                    {staffSession.departmentId ? ` · ${staffSession.departmentId}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label={t.auth.signOutBtn}
                  className="rounded-lg border border-indigo-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:border-violet-400/25 dark:text-[#D8DCEB] dark:hover:bg-rose-950/50 dark:hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : citizenAuthed ? (
              <div className="midnights-subcard flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-emerald-700 dark:text-emerald-300">
                    {t.auth.citizenSessionBadge}
                  </p>
                  <p className="truncate font-mono text-[10px] text-slate-600 dark:text-[#D8DCEB]/75">
                    {getCitizenSessionDisplay() ?? 'Citizen'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label={t.auth.signOutBtn}
                  className="rounded-lg border border-indigo-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:border-violet-400/25 dark:text-[#D8DCEB] dark:hover:bg-rose-950/50 dark:hover:text-rose-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                to="/"
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-white/90 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 dark:border-violet-400/35 dark:bg-[#171B3D] dark:text-violet-200 dark:hover:bg-violet-500/20"
              >
                <Lock className="h-3.5 w-3.5" />
                {t.landing.loginBtn}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F5F3FF] text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      <CelestialSkyOverlay />

      <div className="relative z-10 flex min-h-screen">
        {/* Desktop Persistent Sidebar */}
        <aside
          className={`hidden lg:flex lg:shrink-0 lg:flex-col border-r border-indigo-200/75 bg-white/80 backdrop-blur-md transition-all duration-200 dark:border-violet-400/20 dark:bg-[#0E132E]/88 ${
            collapsed ? 'lg:w-20' : 'lg:w-68'
          }`}
        >
          <div className="sticky top-0 h-screen overflow-y-auto midnights-scroll">
            {sidebarContent(false)}
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative z-10 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-indigo-200 bg-white dark:border-violet-400/30 dark:bg-[#0E132E]">
              {sidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Workspace Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="sticky top-0 z-30 border-b border-indigo-200/75 bg-white/82 px-4 py-3 backdrop-blur-md sm:px-6 dark:border-violet-400/20 dark:bg-[#0B1026]/85">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label={t.shell.openMenu}
                  className="rounded-xl border border-indigo-200 bg-white p-2 text-[#0B1026] lg:hidden dark:border-violet-400/25 dark:bg-[#171B3D] dark:text-[#F5F3FF]"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0B1026] dark:text-[#F5F3FF]">
                    {portalMeta.name}
                  </p>
                  <p className="hidden truncate text-[11px] text-slate-600 sm:block dark:text-[#D8DCEB]/75">
                    {portalMeta.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Language Switcher */}
                <label className="sr-only" htmlFor="header-language-select">
                  {t.nav.languageLabel}
                </label>
                <select
                  id="header-language-select"
                  aria-label={t.nav.languageLabel}
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  className="rounded-xl border border-indigo-200 bg-white/85 px-2.5 py-1.5 text-xs font-semibold text-[#0B1026] focus:border-violet-400 focus:outline-none dark:border-violet-400/25 dark:bg-[#171B3D]/90 dark:text-[#F5F3FF]"
                >
                  <option value="en">EN</option>
                  <option value="mr">मराठी</option>
                  <option value="hi">हिन्दी</option>
                </select>

                {/* Theme Toggle */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
                  title={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
                  className="rounded-xl border border-indigo-200 bg-white/85 p-2 text-[#0B1026] hover:bg-indigo-50 dark:border-violet-400/25 dark:bg-[#171B3D]/90 dark:text-[#F5F3FF] dark:hover:bg-violet-500/15"
                >
                  {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
                </button>

                {/* Notifications */}
                <NotificationCenter authRole={effectiveNotifRole} />

                {/* Clean Sign Out button for authenticated sessions */}
                {(staffSession || citizenAuthed) && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white/85 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 dark:border-violet-400/25 dark:bg-[#171B3D]/90 dark:text-[#D8DCEB] dark:hover:bg-rose-950/40 dark:hover:text-rose-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {t.auth.signOutBtn}
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
            <PortalErrorBoundary>{children ?? <Outlet />}</PortalErrorBoundary>
          </main>

          {/* Footer */}
          <footer className="border-t border-indigo-200/70 px-4 py-4 text-xs text-slate-600 sm:px-6 dark:border-violet-400/15 dark:text-[#D8DCEB]/70">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MastermindLogo className="h-5 w-5 shrink-0" />
                <span className="mm-brand-gradient font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] font-bold">
                  {t.brand.name}
                </span>
                <span>·</span>
                <span>{t.shell.districtSeal}</span>
              </div>
              <p className="text-[11px]">{t.brand.tagline}</p>
            </div>
          </footer>
        </div>
      </div>

      <StaffLoginModal
        isOpen={loginOpen}
        defaultRole={loginRole}
        onClose={() => setLoginOpen(false)}
      />
    </div>
  );
}
