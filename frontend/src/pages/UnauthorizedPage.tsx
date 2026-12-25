import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  getExplicitStaffSession,
  hasActiveCitizenSession,
  logoutAllSessions,
  PORTAL_ALLOWED_ROLES,
} from '../services/apiClient';
import type { PortalId, StaffRole } from '../types/grievance';
import { CelestialSkyOverlay } from '../components/common/CelestialDecor';

export function UnauthorizedPage() {
  const { t } = useLanguage();
  const location = useLocation();
  const state = (location.state as { from?: string; portal?: PortalId; requiredRole?: StaffRole } | null) ?? null;
  const session = getExplicitStaffSession();
  const isCitizen = hasActiveCitizenSession();

  const requiredList = state?.portal
    ? PORTAL_ALLOWED_ROLES[state.portal].join(' / ')
    : 'OFFICER / SUPERVISOR / HUMAN_REVIEWER';

  const fallbackHome =
    session?.role === 'OFFICER'
      ? '/officer/dashboard'
      : session?.role === 'HUMAN_REVIEWER'
        ? '/human-review/dashboard'
        : session?.role === 'SUPERVISOR'
          ? '/admin/dashboard'
          : isCitizen
            ? '/citizen/dashboard'
            : '/';

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-[#F5F3FF] px-4 py-12 dark:bg-[#0B1026]">
      <CelestialSkyOverlay />
      <div className="midnights-hero relative z-10 w-full max-w-lg rounded-3xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-300 bg-rose-100 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.2em] text-rose-600 dark:text-rose-300">
          403 Forbidden
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#0B1026] dark:text-[#F5F3FF]">
          {t.errors.unauthorizedTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#D8DCEB]/85">
          {t.errors.unauthorizedSubtitle}
        </p>

        <div className="midnights-subcard mt-5 space-y-2 rounded-2xl p-4 text-left text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-slate-500 dark:text-[#D8DCEB]/70">
              {t.errors.requiredRolesLabel}:
            </span>
            <span className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{requiredList}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-slate-500 dark:text-[#D8DCEB]/70">
              {t.errors.currentSessionLabel}:
            </span>
            <span className="font-semibold text-indigo-700 dark:text-violet-300">
              {session
                ? `${session.role} (${session.actorId})`
                : isCitizen
                  ? 'CITIZEN'
                  : t.errors.notSignedInLabel}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            onClick={() => logoutAllSessions()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
          >
            <Lock className="h-3.5 w-3.5" />
            {t.auth.switchRole}
          </Link>
          <Link
            to={fallbackHome}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-4 py-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 dark:border-violet-400/30 dark:bg-[#171B3D] dark:text-[#F5F3FF] dark:hover:bg-violet-500/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.errors.returnCitizenBtn}
          </Link>
        </div>
      </div>
    </div>
  );
}
