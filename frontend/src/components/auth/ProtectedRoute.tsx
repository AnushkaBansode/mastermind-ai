import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Loader2, ShieldAlert } from 'lucide-react';
import {
  getAuthorizedDashboardPath,
  useAuth,
  type UserRole,
} from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { CITIZEN_COPY } from '../../i18n/citizenCopy';
import { BrandEmblem } from '../public/BrandEmblem';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, isInitializing, logout } = useAuth();
  const { language } = useLanguage();
  const copy = CITIZEN_COPY[language].accessDenied;
  const location = useLocation();

  if (isInitializing) {
    return (
      <div
        role="status"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAFAF8] px-4 text-center"
      >
        <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" aria-hidden="true" />
        <p className="text-sm font-medium text-[#4A5B70]">{copy.verifying}</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!allowedRoles.includes(user.role)) {
    const authorizedHome = getAuthorizedDashboardPath(user.role);
    return (
      <div className="hc-surface flex min-h-screen flex-col items-center justify-center bg-[#FAFAF8] px-4 py-12">
        <div className="hc-card w-full max-w-md rounded-2xl border border-[#D5DCE4] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-5 flex items-center justify-center gap-2">
            <BrandEmblem className="h-8 w-8" />
            <span className="hc-text text-sm font-extrabold tracking-tight text-[#0B1F3A]">
              MASTERmind <span className="hc-accent text-[#0F766E]">AI</span>
            </span>
          </div>

          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="hc-text mt-4 text-xl font-extrabold tracking-tight text-[#0B1F3A]">
            {copy.title}
          </h1>
          <p className="hc-muted mt-2 text-sm leading-relaxed text-[#4A5B70]">
            {copy.message}
          </p>

          <p className="hc-surface-alt mt-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#4A5B70]">
            {copy.signedInAs}:{' '}
            <strong className="hc-text text-[#0B1F3A]">{user.role}</strong>
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              to={authorizedHome}
              className="hc-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D5F59]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{copy.returnBtn}</span>
            </Link>
            <button
              type="button"
              onClick={logout}
              className="hc-btn-secondary inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#D5DCE4] bg-white px-4 py-2 text-xs font-semibold text-[#4A5B70] transition-colors hover:bg-[#F1F4F7] hover:text-[#0B1F3A]"
            >
              {copy.signOutBtn}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
