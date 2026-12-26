import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { DevPreviewBanner } from '../../dev/DevPreviewBanner';
import { AccessibilityControls } from '../public/AccessibilityControls';
import { BrandEmblem } from '../public/BrandEmblem';
import { LanguageSelector } from '../public/LanguageSelector';

const HR_NAV = [
  { to: '/human-review/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/human-review/sensitive-cases', label: 'Sensitive Cases', icon: ShieldAlert, end: false },
  { to: '/human-review/history', label: 'Review History', icon: History, end: false },
  { to: '/human-review/notifications', label: 'Notifications', icon: Bell, end: false },
  { to: '/human-review/help', label: 'Help / Guidelines', icon: BookOpen, end: false },
];

/**
 * Independent Layout for Interface 4: Human Review Dashboard.
 * Privacy-first, calm, auditable decision-making workspace strictly for
 * authorised HUMAN_REVIEWER actors.
 */
export function HumanReviewLayout({
  title,
  subtitle,
  breadcrumbs,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const preview = useDevPreview();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const prefix = preview.basePath;
  const displayActor = preview.enabled
    ? preview.adapter?.actorId ?? 'demo_reviewer_01'
    : user?.actorId ?? 'Human Reviewer';

  const handleLogout = () => {
    navigate(preview.enabled ? '/' : '/login', { replace: true });
    if (!preview.enabled) logout();
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-amber-50 text-amber-950 border border-amber-200'
        : 'text-[#334A59] border border-transparent hover:bg-[#F1F5F6] hover:text-[#0F354D]'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F9] text-[#1A2B36]">
      <a
        href="#human-review-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0F354D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to Human Review workspace
      </a>

      {preview.enabled ? <DevPreviewBanner role="HUMAN_REVIEWER" /> : null}

      {/* Top Privacy & Utility Bar */}
      <div className="bg-[#162938] text-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-medium text-[#DCE7EE]">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Sensitive Case Human Review Desk · Auto-Close Hard-Blocked</span>
          </div>
          <div className="flex items-center gap-2">
            <AccessibilityControls variant="toolbar" />
            <LanguageSelector variant="dropdown" idSuffix="hr" />
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1500px] flex-1">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Human Review Navigation"
          className="hidden w-64 shrink-0 flex-col border-r border-[#DCE2E6] bg-white lg:flex"
        >
          <div className="border-b border-[#E7ECEE] px-5 py-5">
            <Link to={`${prefix}/human-review/dashboard`} className="flex items-center gap-2.5">
              <BrandEmblem className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold tracking-tight text-[#0F354D]">
                  MASTERmind <span className="text-[#0D9488]">AI</span>
                </p>
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                  Human Review
                </p>
              </div>
            </Link>
          </div>

          <nav className="flex-1 space-y-1 p-3" aria-label="Human review sections">
            {HR_NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={`${prefix}${to}`} end={end} className={navClass}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="border-t border-[#E7ECEE] p-3">
            <div className="mb-2.5 rounded-xl bg-[#F4F6F8] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0F354D]">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span className="truncate">{displayActor}</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-[#556977]">
                {preview.enabled ? 'Demo Reviewer (Mock)' : 'Authorised Human Reviewer'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50"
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
              className="fixed inset-0 bg-[#0F354D]/50"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-[#E7ECEE] px-4 py-4">
                <span className="text-sm font-extrabold text-[#0F354D]">
                  MASTERmind <span className="text-[#0D9488]">AI</span> · Review
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-[#556977] hover:bg-[#F1F5F6]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3" aria-label="Human review mobile sections">
                {HR_NAV.map(({ to, label, icon: Icon, end }) => (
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
              <div className="border-t border-[#E7ECEE] p-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{preview.enabled ? 'Exit Preview' : 'Logout'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-[#DCE2E6] bg-white/95 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCE2E6] text-[#0F354D] lg:hidden"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  {breadcrumbs && breadcrumbs.length > 0 ? (
                    <nav aria-label="Breadcrumb" className="mb-0.5 flex flex-wrap items-center gap-1 text-[11px] text-[#647885]">
                      {breadcrumbs.map((b, i) => (
                        <span key={`${b.label}-${i}`} className="inline-flex items-center gap-1">
                          {i > 0 ? <span>/</span> : null}
                          {b.to ? (
                            <Link to={b.to} className="font-medium text-[#0D9488] hover:underline">
                              {b.label}
                            </Link>
                          ) : (
                            <span className="font-semibold text-[#334A59]">{b.label}</span>
                          )}
                        </span>
                      ))}
                    </nav>
                  ) : null}
                  <h1 className="truncate text-lg font-extrabold tracking-tight text-[#0F354D] sm:text-xl">
                    {title}
                  </h1>
                  {subtitle ? <p className="truncate text-xs text-[#556977]">{subtitle}</p> : null}
                </div>
              </div>
              <span className="hidden rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900 sm:inline-block">
                {preview.enabled ? 'DEMO PREVIEW · HUMAN_REVIEWER' : 'Role: HUMAN_REVIEWER'}
              </span>
            </div>
          </header>

          <main id="human-review-main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl space-y-6">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
