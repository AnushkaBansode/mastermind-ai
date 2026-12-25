import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, KeyRound } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { grievanceService } from '../../services/grievanceService';
import { MastermindBrandLockup } from '../../components/common/BrandLogo';

export function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [roleHint, setRoleHint] = useState('CITIZEN');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setPendingNotice(false);
    setSuccessMsg(null);
    if (!email.trim()) {
      setErrorMessage('Email address is required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await grievanceService.requestPasswordReset({
        email: email.trim(),
        role_hint: roleHint,
      });
      setSuccessMsg(res.message);
    } catch {
      setPendingNotice(true);
    } finally {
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
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-400/35 dark:bg-rose-950/50 dark:text-rose-100">
            {errorMessage}
          </div>
        )}
        {successMsg && (
          <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900">
            {successMsg}
          </div>
        )}
        {pendingNotice && (
          <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-400/35 dark:bg-amber-950/45 dark:text-amber-100">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t.forgotPassword.backendPendingNotice}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="fp-role" className="mb-1 block text-xs font-semibold">
              {t.landing.roleSelectLabel}
            </label>
            <select
              id="fp-role"
              value={roleHint}
              onChange={(e) => setRoleHint(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
            >
              <option value="CITIZEN">{t.landing.roles.CITIZEN}</option>
              <option value="DEPARTMENT_OFFICER">{t.landing.roles.DEPARTMENT_OFFICER}</option>
              <option value="DEPARTMENT_SUPERVISOR">{t.landing.roles.DEPARTMENT_SUPERVISOR}</option>
              <option value="HUMAN_REVIEWER">{t.landing.roles.HUMAN_REVIEWER}</option>
              <option value="DISTRICT_ADMIN">{t.landing.roles.DISTRICT_ADMIN}</option>
            </select>
          </div>

          <div>
            <label htmlFor="fp-email" className="mb-1 block text-xs font-semibold">
              {t.landing.emailOrUserLabel}
            </label>
            <input
              id="fp-email"
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.landing.emailOrUserPlaceholder}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs text-[#0B1026] dark:border-violet-400/30 dark:bg-[#0B1026]/85 dark:text-[#F5F3FF]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1026] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#171B3D] disabled:opacity-60 dark:bg-violet-500 dark:text-[#0B1026]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {submitting ? t.common.loading : t.forgotPassword.submitBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
