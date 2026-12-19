import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  KeyRound,
  LogOut,
  Shield,
  UserCircle2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { LANDING_COPY } from '../i18n/landingCopy';
import {
  ensureCitizenAuthToken,
  getAnyCachedStaffSession,
  getBackendAuthMode,
  getCachedCitizenAuth,
  loginStaffAccount,
  logoutStaffAccount,
  type StoredStaffSession,
} from '../services/apiClient';
import type { BackendAuthMode, StaffRole } from '../types/grievance';
import { PublicLayout } from '../components/public/PublicLayout';

const STAFF_PORTAL_ROUTE: Record<StaffRole, string> = {
  OFFICER: '/officer',
  HUMAN_REVIEWER: '/reviewer',
  SUPERVISOR: '/supervisor',
};

export function LoginPage() {
  const { language } = useLanguage();
  const copy = LANDING_COPY[language].login;
  const navigate = useNavigate();

  const [authMode, setAuthMode] = useState<BackendAuthMode>('unknown');
  const [citizenSessionId, setCitizenSessionId] = useState<string | null>(
    () => getCachedCitizenAuth()?.sessionId ?? null
  );
  const [citizenBusy, setCitizenBusy] = useState(false);
  const [citizenError, setCitizenError] = useState<string | null>(null);

  const [staffSession, setStaffSession] = useState<StoredStaffSession | null>(() =>
    getAnyCachedStaffSession()
  );
  const [role, setRole] = useState<StaffRole>('OFFICER');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getBackendAuthMode().then((mode) => {
      if (active) setAuthMode(mode);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleStartCitizenSession = async () => {
    setCitizenError(null);
    setCitizenBusy(true);
    try {
      await ensureCitizenAuthToken(false);
      const cached = getCachedCitizenAuth();
      setCitizenSessionId(cached?.sessionId ?? 'active');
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
      const session = await loginStaffAccount({
        role,
        username: username.trim(),
        password,
      });
      setStaffSession(session);
      setPassword('');
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Unable to authenticate staff account.');
    } finally {
      setStaffBusy(false);
    }
  };

  const handleStaffLogout = () => {
    logoutStaffAccount();
    setStaffSession(null);
  };

  const statusText =
    authMode === 'production'
      ? copy.backendOnlineProd
      : authMode === 'development'
        ? copy.backendOnlineDev
        : copy.backendOffline;

  const statusDotClass =
    authMode === 'unknown' ? 'bg-amber-500' : 'bg-[#0F766E]';

  return (
    <PublicLayout>
      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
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
            <p className="hc-muted mt-1.5 max-w-2xl text-sm text-[#4A5B70]">{copy.pageSubtitle}</p>
          </div>
          <div className="hc-card inline-flex items-center gap-2 rounded-full border border-[#D5DCE4] bg-white px-3 py-1.5 text-xs font-medium text-[#162438]">
            <span className={`h-2 w-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
            <span className="hc-muted text-[#4A5B70]">{copy.backendStatusLabel}</span>
            <strong className="hc-text text-[#0B1F3A]">{statusText}</strong>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Card 1: Anonymous Citizen Session (NO fake registration) */}
          <div className="hc-card flex flex-col rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E6F4F1] text-[#0F766E]">
                <UserCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="rounded-full border border-[#99D5CC] bg-[#E6F4F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                {copy.citizenCardBadge}
              </span>
            </div>

            <h2 className="hc-text mt-4 text-lg font-bold text-[#0B1F3A]">
              {copy.citizenCardTitle}
            </h2>
            <p className="hc-muted mt-1.5 text-xs leading-relaxed text-[#4A5B70]">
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

            {citizenSessionId ? (
              <div className="mt-5 space-y-3">
                <div className="flex items-center gap-2 rounded-lg border border-[#99D5CC] bg-[#E6F4F1] p-3 text-xs text-[#0B1F3A]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold">{copy.citizenActiveTitle}</p>
                    <p className="truncate font-mono text-[11px] text-[#0F766E]">
                      {citizenSessionId}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Link
                    to="/submit"
                    className="hc-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D5F59]"
                  >
                    <span>{copy.citizenGoSubmit}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/track"
                    className="hc-btn-secondary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#0B1F3A]/30 bg-white px-4 py-2 text-xs font-semibold text-[#0B1F3A] hover:bg-[#F1F4F7]"
                  >
                    <span>{copy.citizenGoTrack}</span>
                  </Link>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={citizenBusy}
                onClick={() => void handleStartCitizenSession()}
                className="hc-btn-primary mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0D5F59] disabled:opacity-60"
              >
                <span>{citizenBusy ? copy.citizenStartingBtn : copy.citizenStartBtn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <p className="hc-muted mt-auto pt-4 text-[11px] leading-relaxed text-[#64748B]">
              {copy.citizenNoRegisterNote}
            </p>
          </div>

          {/* Card 2: Authorized Staff Login (POST /api/auth/login) */}
          <div className="hc-card flex flex-col rounded-2xl border border-[#D5DCE4] bg-white p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#5EEAD4]">
                <Shield className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="rounded-full border border-[#CBD5E1] bg-[#F1F4F7] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B1F3A]">
                {copy.staffCardBadge}
              </span>
            </div>

            <h2 className="hc-text mt-4 text-lg font-bold text-[#0B1F3A]">
              {copy.staffCardTitle}
            </h2>
            <p className="hc-muted mt-1.5 text-xs leading-relaxed text-[#4A5B70]">
              {copy.staffCardBody}
            </p>

            {staffSession ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-[#99D5CC] bg-[#E6F4F1] p-4 text-xs text-[#0B1F3A]">
                  <p className="font-semibold">
                    {copy.staffSignedInTitle} {staffSession.role}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#0F766E]">
                    {staffSession.actorId}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => navigate(STAFF_PORTAL_ROUTE[staffSession.role])}
                    className="hc-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132D52]"
                  >
                    <span>{copy.openPortalBtn}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleStaffLogout}
                    className="hc-btn-secondary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#162438] hover:bg-[#F1F4F7]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{copy.signOutBtn}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleStaffLogin} noValidate className="mt-4 space-y-3">
                {staffError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{staffError}</span>
                  </div>
                ) : null}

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

                <button
                  type="submit"
                  disabled={staffBusy}
                  className="hc-btn-primary mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0B1F3A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132D52] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{staffBusy ? copy.submittingStaffBtn : copy.submitStaffBtn}</span>
                </button>
              </form>
            )}

            <p className="hc-muted mt-auto pt-4 text-[11px] leading-relaxed text-[#64748B]">
              {copy.noPublicRoleNote}
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
