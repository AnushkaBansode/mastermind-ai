import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Info, ShieldAlert, UserCheck } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { NANDED_ASSETS } from '../../constants/nandedMedia';
import { ApiError, ensureCitizenAuthToken } from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type { SupportedLanguage } from '../../types/grievance';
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

export function RegisterPage() {
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [preferredLang, setPreferredLang] = useState<SupportedLanguage>(language);
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [registrationResult, setRegistrationResult] = useState<{
    message: string;
    actorId?: string;
    verificationStatus?: string;
    isVerified?: boolean;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingBackendNotice, setPendingBackendNotice] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    setErrorMessage(null);
    setRegistrationResult(null);
    setPendingBackendNotice(false);

    const cleanedName = fullName.trim();
    const cleanedEmail = email.trim().toLowerCase();
    const cleanedMobile = mobile.trim();

    if (cleanedName.length < 2 || !cleanedEmail) {
      setErrorMessage(t.register.missingRequiredError);
      return;
    }
    if (!EMAIL_PATTERN.test(cleanedEmail)) {
      setErrorMessage(t.register.invalidEmailError);
      return;
    }
    if (!/^\d{10}$/.test(cleanedMobile)) {
      setErrorMessage(t.register.invalidMobileError);
      return;
    }
    if (!isStrongPassword(password)) {
      setErrorMessage(t.register.weakPasswordError);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t.register.passwordMismatchError);
      return;
    }
    if (!consent) {
      setErrorMessage(t.register.consentRequiredError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const res = await grievanceService.registerCitizenAccount({
        full_name: cleanedName,
        email: cleanedEmail,
        mobile_number: cleanedMobile,
        password,
        confirm_password: confirmPassword,
        preferred_language: preferredLang,
        privacy_consent: consent,
      });
      setRegistrationResult({
        message: res.message,
        actorId: res.actor_id,
        verificationStatus: res.verification_status,
        isVerified: res.is_verified,
      });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setPendingBackendNotice(true);
        } else if (err.status === 409) {
          setErrorMessage(t.register.duplicateEmailError);
        } else {
          setErrorMessage(err.detail || t.register.networkError);
        }
      } else {
        setErrorMessage(t.register.networkError);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEnterCitizenSession = async () => {
    try {
      await ensureCitizenAuthToken(true, preferredLang);
      navigate('/citizen/dashboard', { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start citizen session.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F3FF] px-4 py-8 text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-violet-300"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.register.backToLogin}
          </Link>
          <MastermindBrandLockup brandName={t.brand.name} size="xs" />
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-indigo-200/80 bg-white/90 shadow-xl lg:grid-cols-12 dark:border-violet-400/25 dark:bg-[#171B3D]/90">
          {/* Nanded Identity Side */}
          <div className="relative min-h-60 lg:col-span-5">
            <img
              src={NANDED_ASSETS.godavariTrikut.src}
              alt={NANDED_ASSETS.godavariTrikut.alt}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06091A]/92 via-[#0B1026]/65 to-[#0B1026]/30" />
            <div className="relative z-10 flex h-full flex-col justify-end p-6 text-[#F5F3FF] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                {t.portalHeroes.districtBadge}
              </p>
              <h1 className="text-xl font-bold">{t.register.title}</h1>
              <p className="text-xs text-[#D8DCEB]/90">{t.register.subtitle}</p>
              <div className="rounded-xl border border-amber-300/35 bg-[#0B1026]/75 p-3 text-[11px] text-amber-100">
                <p className="font-semibold inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {t.register.staffNoticeTitle}
                </p>
                <p className="mt-1 opacity-90">{t.register.staffNoticeBody}</p>
              </div>
            </div>
          </div>

          {/* Form Side */}
          <div className="p-6 sm:p-8 lg:col-span-7 space-y-4">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-400/40 dark:bg-rose-950/50 dark:text-rose-100"
              >
                {errorMessage}
              </div>
            )}
            {registrationResult && (
              <div
                role="status"
                className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-950/45 dark:text-emerald-100"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                  <div className="space-y-1">
                    <p className="font-bold">{t.register.successHeading}</p>
                    <p>{registrationResult.message}</p>
                    {registrationResult.actorId && (
                      <p className="font-mono text-[11px]">
                        {t.register.actorIdLabel}: {registrationResult.actorId}
                      </p>
                    )}
                    {registrationResult.verificationStatus && (
                      <p className="font-semibold">
                        {t.register.verificationStatusLabel}: {registrationResult.verificationStatus}
                      </p>
                    )}
                    {registrationResult.isVerified === false && (
                      <p className="opacity-90">{t.register.verificationPendingNotice}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-[#0B1026]"
                  >
                    {t.register.proceedToLoginBtn}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleEnterCitizenSession()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 px-3.5 py-2 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {t.landing.citizenSessionBtn}
                  </button>
                </div>
              </div>
            )}
            {pendingBackendNotice && (
              <div
                role="status"
                className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/45 dark:text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{t.register.backendPendingNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleEnterCitizenSession()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2 text-xs font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026]"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {t.landing.citizenSessionBtn}
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="reg-fullname" className="mb-1 block text-xs font-semibold">
                  {t.register.fullNameLabel}
                </label>
                <input
                  id="reg-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-email" className="mb-1 block text-xs font-semibold">
                    {t.register.emailLabel}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-mobile" className="mb-1 block text-xs font-semibold">
                    {t.register.mobileLabel}
                  </label>
                  <input
                    id="reg-mobile"
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-password" className="mb-1 block text-xs font-semibold">
                    {t.register.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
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
                  <label htmlFor="reg-confirm" className="mb-1 block text-xs font-semibold">
                    {t.register.confirmPasswordLabel}
                  </label>
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-lang" className="mb-1 block text-xs font-semibold">
                  {t.register.preferredLangLabel}
                </label>
                <select
                  id="reg-lang"
                  value={preferredLang}
                  onChange={(e) => setPreferredLang(e.target.value as SupportedLanguage)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
                >
                  <option value="en">English</option>
                  <option value="mr">मराठी</option>
                  <option value="hi">हिन्दी</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700 dark:text-[#D8DCEB]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-indigo-600"
                />
                <span>{t.register.consentLabel}</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-60 dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
              >
                {submitting ? t.common.loading : t.register.submitBtn}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
