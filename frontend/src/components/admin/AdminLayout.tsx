import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  Building2,
  History,
  Landmark,
  Layers,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  MapPin,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDevPreview } from '../../dev/DevPreviewContext';
import { DevPreviewBanner } from '../../dev/DevPreviewBanner';
import { AccessibilityControls } from '../public/AccessibilityControls';
import { BrandEmblem } from '../public/BrandEmblem';
import { LanguageSelector } from '../public/LanguageSelector';

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'District Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/incidents', label: 'Civic Incident Command', icon: Layers, end: false },
  { to: '/admin/departments', label: 'Departments', icon: Building2, end: false },
  { to: '/admin/geographic', label: 'Geographic Intelligence', icon: MapPin, end: false },
  { to: '/admin/escalations', label: 'SLA & Escalations', icon: AlertOctagon, end: false },
  { to: '/admin/insights', label: 'AI District Insights', icon: Lightbulb, end: false },
  { to: '/admin/audit-logs', label: 'Audit & Reports', icon: History, end: false },
];

/**
 * Independent Layout for Interface 5: Administrator / Collector Dashboard.
 * District Intelligence & Civic Incident Command Centre backed by the
 * existing backend `SUPERVISOR` role (no invented role claims).
 */
export function AdminLayout({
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
    ? preview.adapter?.actorId ?? 'demo_collector_01'
    : user?.actorId ?? 'District Supervisor';

  const handleLogout = () => {
    navigate(preview.enabled ? '/' : '/login', { replace: true });
    if (!preview.enabled) logout();
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-[#0D9488] text-white shadow-xs'
        : 'text-[#C2D4DF] hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F6F8] text-[#1A2B36]">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0D9488] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to District Command Centre
      </a>

      {preview.enabled ? <DevPreviewBanner role="ADMIN" /> : null}

      {/* Top District Utility Bar */}
      <div className="border-b border-[#071521] bg-[#071521] text-white">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-medium text-[#D1E2EB]">
            <Landmark className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
            <span>District Grievance Command Centre · Nanded District</span>
          </div>
          <div className="flex items-center gap-2">
            <AccessibilityControls variant="toolbar" />
            <LanguageSelector variant="dropdown" idSuffix="admin" />
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1560px] flex-1">
        {/* Desktop Sidebar */}
        <aside
          aria-label="Administrator Command Navigation"
          className="hidden w-72 shrink-0 flex-col bg-[#0C1F2E] text-white lg:flex"
        >
          <div className="border-b border-white/10 px-5 py-5">
            <Link to={`${prefix}/admin/dashboard`} className="flex items-center gap-2.5">
              <BrandEmblem className="h-9 w-9 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold tracking-tight text-white">
                  MASTERmind <span className="text-[#5EEAD4]">AI</span>
                </p>
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#8CCBC5]">
                  District Command
                </p>
              </div>
            </Link>
          </div>

          <nav className="flex-1 space-y-1 p-3" aria-label="District command sections">
            {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={`${prefix}${to}`} end={end} className={navClass}>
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
              <p className="mt-0.5 truncate text-[11px] text-[#C2D4DF]">
                {preview.enabled ? 'Demo Collector (Mock)' : 'Role: SUPERVISOR (Backend Scope)'}
              </p>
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
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0C1F2E] text-white shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
                <span className="text-sm font-extrabold">
                  MASTERmind <span className="text-[#5EEAD4]">AI</span> · Command
                </span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-[#C2D4DF] hover:bg-white/10"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3" aria-label="District command mobile sections">
                {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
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

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-[#D8E0E5] bg-white/95 backdrop-blur-xs">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation menu"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D8E0E5] text-[#0F354D] lg:hidden"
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
              <span className="hidden rounded-full border border-[#0C1F2E]/20 bg-[#0C1F2E]/5 px-3 py-1 text-[11px] font-bold text-[#0C1F2E] sm:inline-block">
                {preview.enabled ? 'DEMO PREVIEW · ADMIN' : 'Authorised Scope: SUPERVISOR'}
              </span>
            </div>
          </header>

          <main id="admin-main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-6xl space-y-6">{children}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
