import { useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Info, KeyRound, ShieldAlert } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { ApiError } from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import { MastermindBrandLockup } from '../../components/common/BrandLogo';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password)
  );
}

export function ForgotPasswordPage() {
  const { language, t } = useLanguage();
  const [searchParams] = useSearchParams();
  const urlToken = (searchParams.get('token') ?? '').trim();

  const [step, setStep] = useState<'request' | 'reset'>(urlToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [roleHint, setRoleHint] = useState('CITIZEN');
  const [resetToken, setResetToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState(false);
  const [requestResult, setRequestResult] = useState<{
    message: string;
    deliveryConfigured: boolean;
  } | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

  const isStaffRole = roleHint !== 'CITIZEN';

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    setErrorMessage(null);
    setPendingNotice(false);
    setRequestResult(null);

    if (isStaffRole) {
      setErrorMessage(t.forgotPassword.staffResetBlockedNotice);
      return;
    }

    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setErrorMessage(t.forgotPassword.missingEmailError);
      return;
    }
    if (!EMAIL_PATTERN.test(cleanedEmail)) {
      setErrorMessage(t.forgotPassword.invalidEmailError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await grievanceService.requestPasswordReset({
        email: cleanedEmail,
        role_hint: roleHint,
        language_hint: language,
      });
      setRequestResult({
        message: res.message,
        deliveryConfigured: Boolean(res.delivery_configured),
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setPendingNotice(true);
        } else {
          setErrorMessage(err.detail || t.forgotPassword.networkError);
        }
      } else {
        setErrorMessage(t.forgotPassword.networkError);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    setErrorMessage(null);
    setPendingNotice(false);
    setResetSuccessMsg(null);

    const cleanedToken = resetToken.trim();
    if (cleanedToken.length < 16) {
      setErrorMessage(t.forgotPassword.missingTokenError);
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setErrorMessage(t.forgotPassword.weakPasswordError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(t.forgotPassword.passwordMismatchError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await grievanceService.confirmPasswordReset({
        token: cleanedToken,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setResetSuccessMsg(res.message);
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setPendingNotice(true);
        } else {
          setErrorMessage(err.detail || t.forgotPassword.networkError);
        }
      } else {
        setErrorMessage(t.forgotPassword.networkError);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F3FF] px-4 py-12 text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      <div className="midnights-hero w-full max-w-md rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-violet-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.register.backToLogin}
          </Link>
          <MastermindBrandLockup brandName={t.brand.name} size="xs" />
        </div>

        <div>
          <h1 className="text-xl font-bold">{t.forgotPassword.title}</h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#D8DCEB]/80">
            {t.forgotPassword.subtitle}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-400/35 dark:bg-rose-950/50 dark:text-rose-100"
          >
            {errorMessage}
          </div>
        )}

        {requestResult && step === 'request' && (
          <div
            role="status"
            className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-100"
          >
            <p>{requestResult.message}</p>
            {!requestResult.deliveryConfigured && (
              <p className="text-[11px] opacity-90">{t.forgotPassword.deliveryPendingNote}</p>
            )}
          </div>
        )}

        {resetSuccessMsg && step === 'reset' && (
          <div
            role="status"
            className="space-y-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-400/35 dark:bg-emerald-950/45 dark:text-emerald-100"
          >
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
              <div className="space-y-1">
                <p className="font-bold">{t.forgotPassword.resetSuccessTitle}</p>
                <p>{resetSuccessMsg}</p>
              </div>
            </div>
            <Link
              to="/"
              className="inline-flex items-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-[#0B1026]"
            >
              {t.forgotPassword.goToLoginBtn}
            </Link>
          </div>
        )}

        {pendingNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t.forgotPassword.backendPendingNotice}</p>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestSubmit} noValidate className="space-y-3.5">
            <div>
              <label htmlFor="fp-role" className="mb-1 block text-xs font-semibold">
                {t.landing.roleSelectLabel}
              </label>
              <select
                id="fp-role"
                value={roleHint}
                onChange={(e) => {
                  setRoleHint(e.target.value);
                  setErrorMessage(null);
                  setRequestResult(null);
                }}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
              >
                <option value="CITIZEN">{t.landing.roles.CITIZEN}</option>
                <option value="DEPARTMENT_OFFICER">{t.landing.roles.DEPARTMENT_OFFICER}</option>
                <option value="DEPARTMENT_SUPERVISOR">{t.landing.roles.DEPARTMENT_SUPERVISOR}</option>
                <option value="HUMAN_REVIEWER">{t.landing.roles.HUMAN_REVIEWER}</option>
                <option value="DISTRICT_ADMIN">{t.landing.roles.DISTRICT_ADMIN}</option>
              </select>
            </div>

            {isStaffRole && (
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{t.forgotPassword.staffResetBlockedNotice}</p>
              </div>
            )}

            <div>
              <label htmlFor="fp-email" className="mb-1 block text-xs font-semibold">
                {t.landing.emailOrUserLabel}
              </label>
              <input
                id="fp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.landing.emailOrUserPlaceholder}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || isStaffRole}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-60 dark:bg-violet-500 dark:text-[#0B1026]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {submitting ? t.common.loading : t.forgotPassword.submitBtn}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmResetSubmit} noValidate className="space-y-3.5">
            <div>
              <label htmlFor="fp-token" className="mb-1 block text-xs font-semibold">
                {t.forgotPassword.tokenLabel}
              </label>
              <input
                id="fp-token"
                type="text"
                autoComplete="off"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder={t.forgotPassword.tokenPlaceholder}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-mono text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
              />
            </div>

            <div>
              <label htmlFor="fp-new-password" className="mb-1 block text-xs font-semibold">
                {t.forgotPassword.newPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="fp-new-password"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white py-2 pl-3.5 pr-9 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t.landing.hidePassword : t.landing.showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="fp-confirm-password" className="mb-1 block text-xs font-semibold">
                {t.forgotPassword.confirmPasswordLabel}
              </label>
              <input
                id="fp-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-60 dark:bg-violet-500 dark:text-[#0B1026]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {submitting ? t.common.loading : t.forgotPassword.confirmResetBtn}
            </button>
          </form>
        )}

        <div className="border-t border-indigo-200/60 pt-3 text-center dark:border-violet-400/20">
          <button
            type="button"
            onClick={() => {
              setStep((s) => (s === 'request' ? 'reset' : 'request'));
              setErrorMessage(null);
              setPendingNotice(false);
            }}
            className="text-xs font-semibold text-indigo-700 hover:underline dark:text-violet-300"
          >
            {step === 'request' ? t.forgotPassword.haveTokenToggle : t.forgotPassword.backToRequestToggle}
          </button>
        </div>
      </div>
    </div>
  );
}
