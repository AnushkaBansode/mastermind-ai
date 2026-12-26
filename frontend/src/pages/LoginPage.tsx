import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  CheckCircle2,
  FlaskConical,
  Info,
  KeyRound,
  Landmark,
  LogOut,
  Shield,
  ShieldAlert,
  UserCircle2,
} from 'lucide-react';
import { getAuthorizedDashboardPath, useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LANDING_COPY } from '../i18n/landingCopy';
import type { StaffRole } from '../types/grievance';
import { PublicLayout } from '../components/public/PublicLayout';

export function LoginPage() {
  const { user, authMode, startCitizenSession, loginStaff, logout } = useAuth();
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].login;
  const navigate = useNavigate();
  const location = useLocation();

  const [citizenBusy, setCitizenBusy] = useState(false);
  const [citizenError, setCitizenError] = useState<string | null>(null);

  const [showStaffForm, setShowStaffForm] = useState(false);
  const [role, setRole] = useState<StaffRole>('OFFICER');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  const redirectAfterAuth = (authorizedRole: Parameters<typeof getAuthorizedDashboardPath>[0]) => {
    const requestedFrom = (location.state as { from?: string } | null)?.from;
    const home = getAuthorizedDashboardPath(authorizedRole);
    if (requestedFrom && requestedFrom.startsWith(home)) {
      navigate(requestedFrom, { replace: true });
      return;
    }
    navigate(home, { replace: true });
  };

  const handleStartCitizenSession = async () => {
    setCitizenError(null);
    setCitizenBusy(true);
    try {
      const authenticated = await startCitizenSession();
      redirectAfterAuth(authenticated.role);
    } catch (err) {
      setCitizenError(
        err instanceof Error ? err.message : 'Unable to start citizen session on backend.'
      );
    } finally {
      setCitizenBusy(false);
    }
  };

  const handleStaffLogin = async (event: FormEvent) => {
    event.preventDefault();
    setStaffError(null);

    if (!username.trim() || !password) {
      setStaffError(copy.validationRequired);
      return;
    }

    setStaffBusy(true);
    try {
      const authenticated = await loginStaff({
        role,
        username: username.trim(),
        password,
      });
      setPassword('');
      redirectAfterAuth(authenticated.role);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Unable to authenticate staff account.');
    } finally {
      setStaffBusy(false);
    }
  };

  const statusText =
    authMode === 'production'
      ? copy.backendOnlineProd
      : authMode === 'development'
        ? copy.backendOnlineDev
        : copy.backendOffline;

  const statusDotClass = authMode === 'unknown' ? 'bg-amber-500' : 'bg-[#0F766E]';

  return (
    <PublicLayout>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="hc-accent inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{copy.backToHome}</span>
        </Link>

        <div className="mt-4 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="hc-text text-2xl font-extrabold tracking-tight text-[#0B1F3A] sm:text-3xl">
              {copy.pageTitle}
            </h1>
            <p className="hc-muted mt-1.5 max-w-xl text-sm text-[#4A5B70]">{copy.pageSubtitle}</p>
          </div>
          <div className="hc-card inline-flex items-center gap-2 rounded-full border border-[#D5DCE4] bg-white px-3 py-1.5 text-xs font-medium text-[#162438]">
            <span className={`h-2 w-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
            <span className="hc-muted text-[#4A5B70]">{copy.backendStatusLabel}</span>
            <strong className="hc-text text-[#0B1F3A]">{statusText}</strong>
          </div>
        </div>

        {/* If already authenticated, show clear authorized destination */}
        {user ? (
          <div className="hc-card mt-8 rounded-2xl border border-[#99D5CC] bg-white p-6 shadow-xs">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#0F766E]" aria-hidden="true" />
                <div>
                  <p className="hc-text text-sm font-bold text-[#0B1F3A]">
                    {copy.staffSignedInTitle} {user.role}
                  </p>
                  <p className="hc-muted mt-0.5 font-mono text-xs text-[#4A5B70]">
                    {user.actorId}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(getAuthorizedDashboardPath(user.role))}
                  className="hc-btn-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0D5F59]"
                >
                  <span>{copy.openPortalBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="hc-btn-secondary inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#162438] hover:bg-[#F1F4F7]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.signOutBtn}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {/* Primary: Citizen Anonymous Session Access */}
            <div className="hc-card rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs sm:p-8">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E6F4F1] text-[#0F766E]">
                    <UserCircle2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="hc-text text-lg font-bold text-[#0B1F3A]">
                      {copy.citizenCardTitle}
                    </h2>
                    <span className="mt-0.5 inline-block rounded-full border border-[#99D5CC] bg-[#E6F4F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      {copy.citizenCardBadge}
                    </span>
                  </div>
                </div>
              </div>

              <p className="hc-muted mt-4 text-sm leading-relaxed text-[#4A5B70]">
                {copy.citizenCardBody}
              </p>

              <div className="hc-surface-alt mt-4 flex items-start gap-2 rounded-lg border border-[#CBD5E1] bg-[#F1F4F7] p-3 text-xs text-[#334155]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" aria-hidden="true" />
                <p className="hc-muted leading-relaxed">{copy.citizenSessionNote}</p>
              </div>

              {citizenError ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{citizenError}</span>
                </div>
              ) : null}

              <button
                type="button"
                disabled={citizenBusy}
                onClick={() => void handleStartCitizenSession()}
                className="hc-btn-primary mt-5 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D5F59] disabled:opacity-60 sm:w-auto"
              >
                <span>{citizenBusy ? copy.citizenStartingBtn : copy.citizenStartBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <p className="hc-muted mt-4 text-[11px] text-[#64748B]">
                {copy.citizenNoRegisterNote}
              </p>
            </div>

            {/* Secondary: Authorized Personnel Sign-In (collapsed by default to stay uncluttered) */}
            <div className="hc-card rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
              <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#5EEAD4]">
                    <Shield className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="hc-text text-base font-bold text-[#0B1F3A]">
                      {copy.staffCardTitle}
                    </h2>
                    <p className="hc-muted text-xs text-[#4A5B70]">{copy.staffCardBadge}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStaffForm((prev) => !prev)}
                  className="hc-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#0B1F3A]/25 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F4F7]"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showStaffForm ? 'Hide Form' : copy.submitStaffBtn}</span>
                </button>
              </div>

              {showStaffForm ? (
                <form onSubmit={handleStaffLogin} noValidate className="mt-5 space-y-3.5 border-t border-[#E2E8F0] pt-5">
                  <p className="hc-muted text-xs leading-relaxed text-[#4A5B70]">
                    {copy.noPublicRoleNote}
                  </p>

                  {staffError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{staffError}</span>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="login-staff-username" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
                        {copy.usernameLabel}
                      </label>
                      <input
                        id="login-staff-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={copy.usernamePlaceholder}
                        className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="login-staff-password" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
                        {copy.passwordLabel}
                      </label>
                      <input
                        id="login-staff-password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={copy.passwordPlaceholder}
                        className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="login-staff-role" className="hc-text mb-1 block text-xs font-semibold text-[#162438]">
                        {copy.roleLabel}
                      </label>
                      <select
                        id="login-staff-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value as StaffRole)}
                        className="hc-surface w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#162438] focus:border-[#0F766E] focus:outline-none"
                      >
                        <option value="OFFICER">{copy.roleOfficer}</option>
                        <option value="HUMAN_REVIEWER">{copy.roleReviewer}</option>
                        <option value="SUPERVISOR">{copy.roleSupervisor}</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={staffBusy}
                    className="hc-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132D52] disabled:opacity-60"
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>{staffBusy ? copy.submittingStaffBtn : copy.submitStaffBtn}</span>
                  </button>
                </form>
              ) : null}
            </div>

            {/* Development-Only Preview Options (completely stripped in production builds) */}
            {import.meta.env.DEV ? (
              <div
                role="region"
                aria-label="Development-only dashboard previews"
                className="rounded-2xl border border-amber-400 bg-amber-50/90 p-5 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-900">
                    <FlaskConical className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-amber-950">
                        Development-Only UI Preview
                      </h2>
                      <span className="rounded-full border border-amber-500 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900">
                        Mock Data · Dev Only
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                      Visual inspection shortcuts using isolated synthetic demo data{' '}
                      (<code>DEMO-NND-*</code>). Disabled and removed from production builds. Does
                      not bypass authentication or call backend staff APIs.
                    </p>
                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Link
                        to="/preview/officer/dashboard"
                        className="inline-flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-[#0E7478] bg-white px-4 py-2 text-xs font-bold text-[#0E7478] transition-colors hover:bg-[#EAF4F5]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Preview Officer Dashboard</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/preview/department/dashboard"
                        className="inline-flex min-h-[42px] items-center justify-between gap-2 rounded-xl bg-[#0F354D] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0B2A3E]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Building2 className="h-4 w-4 shrink-0 text-[#5EEAD4]" aria-hidden="true" />
                          <span>Preview Department Dashboard</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/preview/human-review/dashboard"
                        className="inline-flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-amber-500 bg-white px-4 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100/70"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                          <span>Preview Human Review Dashboard</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                      <Link
                        to="/preview/admin/dashboard"
                        className="inline-flex min-h-[42px] items-center justify-between gap-2 rounded-xl bg-[#0C1F2E] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#0F354D]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Landmark className="h-4 w-4 shrink-0 text-[#5EEAD4]" aria-hidden="true" />
                          <span>Preview Administrator / Collector Dashboard</span>
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </PublicLayout>
  );
}
