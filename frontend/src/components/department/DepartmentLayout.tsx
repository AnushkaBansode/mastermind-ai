import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  BarChart3,
  Building2,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { DevPreviewBanner } from '../../dev/DevPreviewBanner';
import { AccessibilityControls } from '../public/AccessibilityControls';
import { BrandEmblem } from '../public/BrandEmblem';
import { LanguageSelector } from '../public/LanguageSelector';

const DEPT_NAV = [
  { to: '/department/dashboard', label: 'Department Overview', icon: LayoutDashboard, end: true },
  { to: '/department/grievances', label: 'All Grievances', icon: ClipboardList, end: false },
  { to: '/department/workload', label: 'Officer Workload', icon: Users, end: false },
  { to: '/department/analytics', label: 'Performance Analytics', icon: BarChart3, end: false },
  { to: '/department/locality', label: 'Locality Intelligence', icon: MapPin, end: false },
  { to: '/department/escalations', label: 'Escalations', icon: AlertOctagon, end: false },
  { to: '/department/audit', label: 'Audit History', icon: History, end: false },
  { to: '/department/profile', label: 'Profile', icon: UserCircle2, end: false },
];

/**
 * Independent Layout for Interface 3: Department Dashboard.
 * Visually coherent with MASTERmind AI's Godavari palette, yet clearly
 * distinct in structure, leadership accent, and navigation from the Officer Workbench.
 */
export function DepartmentLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const preview = useDevPreview();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const prefix = preview.basePath;
  const displayActor = preview.enabled ? preview.adapter?.actorId ?? 'demo_dept_head_01' : user?.actorId ?? 'Supervisor Session';
  const displayDept = preview.enabled
    ? preview.adapter?.departmentName ?? 'Demo Preview'
    : user?.departmentId
      ? `Scope: ${user.departmentId}`
      : 'Authorized Department Head';

  const handleLogout = () => {
    navigate(preview.enabled ? '/' : '/login', { replace: true });
    if (!preview.enabled) logout();
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-[#0F354D] text-white'
        : 'text-[#C8DAE3] hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7F8] text-[#1A2B36]">
      <a
        href="#department-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0E7478] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to Department Dashboard
      </a>

      {preview.enabled ? <DevPreviewBanner role="SUPERVISOR" /> : null}

      {/* Top Utility Bar */}
      <div className="border-b border-[#0B2A3E] bg-[#0B2A3E] text-white">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-medium text-[#D6E6ED]">
            <Building2 className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>Department Operations &amp; Leadership · Nanded District</span>
          </div>
          <div className="flex items-center gap-2">
            <AccessibilityControls variant="toolbar" />
            <LanguageSelector variant="dropdown" idSuffix="department" />
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1520px] flex-1">
        {/* Distinct Deep River-Blue Leadership Sidebar */}
        <aside
          aria-label="Department Dashboard Navigation"
          className="hidden w-68 shrink-0 flex-col bg-[#0F354D] text-white lg:flex"
        >
          <div className="border-b border-white/10 px-5 py-5">
            <Link to={`${prefix}/department/dashboard`} className="flex items-center gap-2.5">
              <BrandEmblem className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold tracking-tight text-white">
                  MASTERmind <span className="text-[#5EEAD4]">AI</span>
                </p>
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#8FCAD0]">
                  Department Console
                </p>
              </div>
            </Link>
          </div>

          <nav className="flex-1 space-y-1 p-3" aria-label="Department sections">
            {DEPT_NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={`${prefix}${to}`}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#0E7478] text-white shadow-xs'
                      : 'text-[#C8DAE3] hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-white/10 p-3">
            <div className="mb-2.5 rounded-xl bg-white/10 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
                <span className="truncate">{displayActor}</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#C8DAE3]">{displayDept}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-rose-200 transition-colors hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{preview.enabled ? 'Exit Preview' : 'Logout'}</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0F354D] text-white shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
                <span className="text-sm font-extrabold">
                  MASTERmind <span className="text-[#5EEAD4]">AI</span> · Department
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-[#C8DAE3] hover:bg-white/10"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3" aria-label="Department mobile sections">
                {DEPT_NAV.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={`${prefix}${to}`}
                    end={end}
                    onClick={() => setDrawerOpen(false)}
                    className={navClass}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </nav>
              <div className="border-t border-white/10 p-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{preview.enabled ? 'Exit Preview' : 'Logout'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-[#DDE3E6] bg-white/95 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DDE3E6] text-[#0F354D] lg:hidden"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-[#0F354D] sm:text-xl">
                    {title}
                  </h1>
                  {subtitle ? (
                    <p className="truncate text-xs text-[#556977]">{subtitle}</p>
                  ) : null}
                </div>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                <span className="rounded-full border border-[#0F354D]/25 bg-[#0F354D]/5 px-3 py-1 text-[11px] font-bold text-[#0F354D]">
                  {preview.enabled ? 'DEMO PREVIEW · SUPERVISOR' : 'Role: SUPERVISOR'}
                </span>
              </div>
            </div>
          </header>

          <main id="department-main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl space-y-6">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
