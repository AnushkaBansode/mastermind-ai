import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  MapPin,
  Moon,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { NANDED_ASSETS } from '../../constants/nandedMedia';
import {
  PortalInfoModal,
  type PortalInfoModalContent,
} from '../../components/common/PortalInfoModal';
import { BackendStatusIndicator } from '../../components/common/BackendStatusIndicator';
import {
  ApiError,
  canRoleAccessPortal,
  ensureCitizenAuthToken,
  getCitizenAuthKind,
  getExplicitStaffSession,
  getLoginHint,
  hasActiveCitizenSession,
  isDemoPreviewEnabled,
  loginCitizenAccount,
  loginStaffAccount,
  PORTAL_ALLOWED_ROLES,
  saveLoginHint,
  startPreviewCitizenSession,
} from '../../services/apiClient';
import { grievanceService } from '../../services/grievanceService';
import type {
  BackendAuthMode,
  DepartmentRecord,
  PortalId,
  StaffRole,
  SupportedLanguage,
  UiPresentationRole,
} from '../../types/grievance';
import { MastermindBrandLockup, MastermindLogo } from '../../components/common/BrandLogo';
import {
  HumanOversightShieldIcon,
  IntelligentClassificationIcon,
  MultiAgentCoordinationIcon,
  MultilingualAccessIcon,
  ProactiveSlaClockIcon,
  TransparentTrackingIcon,
} from '../../components/landing/FeatureCardIcons';
import { LandingGovFooter } from '../../components/layout/LandingGovFooter';

const ROLE_TO_BACKEND: Record<Exclude<UiPresentationRole, 'CITIZEN'>, StaffRole> = {
  DEPARTMENT_OFFICER: 'OFFICER',
  DEPARTMENT_SUPERVISOR: 'SUPERVISOR',
  HUMAN_REVIEWER: 'HUMAN_REVIEWER',
  DISTRICT_ADMIN: 'SUPERVISOR',
};

const PORTAL_DEFAULT_ROUTE: Record<PortalId, string> = {
  citizen: '/citizen/dashboard',
  officer: '/officer/dashboard',
  department: '/department/dashboard',
  'human-review': '/human-review/dashboard',
  admin: '/admin/dashboard',
};

export function NandedLandingPage() {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState =
    (location.state as { from?: string; portal?: PortalId } | null) ?? null;

  const initialHint = getLoginHint();

  const [uiRole, setUiRole] = useState<UiPresentationRole>(
    initialHint?.uiRole ?? 'CITIZEN'
  );
  const [identifier, setIdentifier] = useState(initialHint?.identifier ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(initialHint));

  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [authMode, setAuthMode] = useState<BackendAuthMode>('unknown');
  const [submitting, setSubmitting] = useState(false);
  const [citizenBusy, setCitizenBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeFeatureKey, setActiveFeatureKey] = useState<
    'multilingual' | 'classification' | 'tracking' | 'multiAgent' | 'oversight' | 'sla' | null
  >(null);

  const activeFeatureModal = useMemo<PortalInfoModalContent | null>(() => {
    if (!activeFeatureKey) return null;
    const titleByKey = {
      multilingual: t.landing.features.multilingualTitle,
      classification: t.landing.features.classificationTitle,
      tracking: t.landing.features.trackingTitle,
      multiAgent: t.landing.features.multiAgentTitle,
      oversight: t.landing.features.oversightTitle,
      sla: t.landing.features.slaTitle,
    } as const;
    const statusByKey = {
      multilingual: t.landing.features.detailStatusCitizenLabel,
      classification: t.landing.features.detailStatusCitizenLabel,
      tracking: t.landing.features.detailStatusSimulatedLabel,
      multiAgent: t.landing.features.detailStatusCitizenLabel,
      oversight: t.landing.features.detailStatusCitizenLabel,
      sla: t.landing.features.detailStatusSyntheticLabel,
    } as const;
    const detail = t.landing.features.details[activeFeatureKey];
    return {
      title: titleByKey[activeFeatureKey],
      statusBadge: statusByKey[activeFeatureKey],
      summary: detail.summary,
      sections: [
        {
          heading: t.landing.features.staffSectionLabel,
          body: detail.staffWorkflow,
        },
        {
          heading: t.landing.features.accuracySectionLabel,
          body: detail.accuracyNote,
        },
      ],
      ctaLabel: detail.ctaLabel,
      ctaTo: detail.ctaTo,
    };
  }, [activeFeatureKey, t]);

  useEffect(() => {
    let active = true;
    void grievanceService
      .listDepartments()
      .then((rows) => {
        if (active) setDepartments(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const handleAuthModeDetected = useCallback((mode: BackendAuthMode) => {
    setAuthMode(mode);
  }, []);

  const currentStaff = getExplicitStaffSession();
  const currentCitizen = hasActiveCitizenSession();
  const citizenAuthKind = currentCitizen ? getCitizenAuthKind() : null;

  const resolveAuthorizedDestination = (
    verifiedRole: StaffRole | 'CITIZEN',
    selectedPortalHint?: PortalId
  ): string => {
    if (
      routeState?.from &&
      routeState.portal &&
      PORTAL_ALLOWED_ROLES[routeState.portal].includes(verifiedRole)
    ) {
      return routeState.from;
    }
    if (verifiedRole === 'CITIZEN') return '/citizen/dashboard';
    if (verifiedRole === 'OFFICER') return '/officer/dashboard';
    if (verifiedRole === 'HUMAN_REVIEWER') return '/human-review/dashboard';
    if (selectedPortalHint === 'department') return '/department/dashboard';
    return '/admin/dashboard';
  };

  const handleContinueExisting = () => {
    if (currentStaff) {
      const targetPortal = currentStaff.preferredPortal;
      if (targetPortal && canRoleAccessPortal(currentStaff, targetPortal, false)) {
        navigate(PORTAL_DEFAULT_ROUTE[targetPortal]);
        return;
      }
      navigate(resolveAuthorizedDestination(currentStaff.role));
      return;
    }
    if (currentCitizen) {
      navigate('/citizen/dashboard');
    }
  };

  const handleCitizenSessionStart = async () => {
    setErrorMessage(null);
    setCitizenBusy(true);
    try {
      if (rememberMe && identifier.trim()) {
        saveLoginHint({ identifier: identifier.trim(), uiRole: 'CITIZEN' });
      } else if (!rememberMe) {
        saveLoginHint(null);
      }

      if (authMode === 'unknown' && isDemoPreviewEnabled()) {
        try {
          await ensureCitizenAuthToken(true, language);
        } catch {
          startPreviewCitizenSession();
        }
      } else {
        await ensureCitizenAuthToken(true, language);
      }
      navigate(resolveAuthorizedDestination('CITIZEN'), { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t.landing.citizenSessionStartError
      );
    } finally {
      setCitizenBusy(false);
    }
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (uiRole === 'CITIZEN') {
      const cleanEmail = identifier.trim().toLowerCase();
      if (!cleanEmail || !password) {
        setErrorMessage(t.landing.citizenCredentialsRequired);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setErrorMessage(t.landing.citizenInvalidEmailError);
        return;
      }

      setSubmitting(true);
      try {
        if (rememberMe) {
          saveLoginHint({ identifier: cleanEmail, uiRole: 'CITIZEN' });
        } else {
          saveLoginHint(null);
        }

        await loginCitizenAccount({
          email: cleanEmail,
          password,
          languageHint: language,
        });
        setPassword('');
        navigate(resolveAuthorizedDestination('CITIZEN'), { replace: true });
      } catch (err) {
        setErrorMessage(
          err instanceof ApiError || err instanceof Error ? err.message : t.landing.authFailedError
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!identifier.trim() || !password) {
      setErrorMessage(t.landing.staffCredentialsRequired);
      return;
    }

    const mappedRole = ROLE_TO_BACKEND[uiRole];
    const preferredPortal: PortalId =
      uiRole === 'DEPARTMENT_SUPERVISOR'
        ? 'department'
        : uiRole === 'DEPARTMENT_OFFICER'
          ? 'officer'
          : uiRole === 'HUMAN_REVIEWER'
            ? 'human-review'
            : 'admin';

    setSubmitting(true);
    try {
      if (rememberMe) {
        saveLoginHint({ identifier: identifier.trim(), uiRole });
      } else {
        saveLoginHint(null);
      }

      const verified = await loginStaffAccount({
        role: mappedRole,
        username: identifier.trim(),
        password,
        departmentId:
          (uiRole === 'DEPARTMENT_OFFICER' || uiRole === 'DEPARTMENT_SUPERVISOR') && departmentId
            ? departmentId
            : null,
        preferredPortal,
      });
      setPassword('');
      navigate(resolveAuthorizedDestination(verified.role, preferredPortal), { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.landing.authFailedError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F3FF] text-[#0B1026] dark:bg-[#0B1026] dark:text-[#F5F3FF]">
      {/* Top Civic Header Bar */}
      <header className="sticky top-0 z-40 border-b border-indigo-200/70 bg-white/88 px-4 py-2.5 backdrop-blur-md sm:px-8 dark:border-violet-400/20 dark:bg-[#0B1026]/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <Link to="/" className="group flex min-w-0 items-center transition-transform duration-200 hover:scale-[1.01]">
            <MastermindBrandLockup
              brandName={t.brand.name}
              subtitle={t.brand.subtitle}
              size="md"
              showSubtitle
            />
          </Link>

          <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3.5">
            <span className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-full border-[1.5px] border-amber-500/60 bg-amber-50/95 px-3.5 py-1.5 text-xs font-bold tracking-wide text-amber-950 shadow-sm shadow-amber-900/10 sm:h-11 sm:whitespace-nowrap sm:px-5 sm:py-0 sm:text-sm dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-100 dark:shadow-[0_2px_12px_rgba(245,158,11,0.14)]">
              <MapPin className="h-4 w-4 shrink-0 text-amber-600 sm:h-[1.05rem] sm:w-[1.05rem] dark:text-amber-300" aria-hidden="true" />
              {t.portalHeroes.districtBadge}
            </span>

            <div className="relative inline-flex items-center">
              <Globe
                className="pointer-events-none absolute left-3 h-4 w-4 text-indigo-600 sm:left-3.5 sm:h-[1.05rem] sm:w-[1.05rem] dark:text-violet-300"
                aria-hidden="true"
              />
              <label className="sr-only" htmlFor="landing-language-select">
                {t.nav.languageLabel}
              </label>
              <select
                id="landing-language-select"
                aria-label={t.nav.languageLabel}
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="h-10 min-w-[8.75rem] cursor-pointer appearance-none rounded-xl border-[1.5px] border-indigo-300/85 bg-white py-2 pl-9 pr-9 text-xs font-bold leading-snug text-[#0B1026] shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50/40 focus:border-violet-400 focus:outline-none sm:h-11 sm:min-w-[9.75rem] sm:pl-10 sm:pr-10 sm:text-sm dark:border-violet-400/45 dark:bg-[#171B3D] dark:text-[#F5F3FF] dark:shadow-[0_2px_12px_rgba(129,140,248,0.16)] dark:hover:border-violet-300/70 dark:hover:bg-[#1D234D]"
              >
                <option value="en">English</option>
                <option value="mr">मराठी</option>
                <option value="hi">हिन्दी</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 h-4 w-4 text-indigo-600 sm:right-3 sm:h-[1.125rem] sm:w-[1.125rem] dark:text-violet-300"
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-indigo-300/85 bg-white text-[#0B1026] shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50/60 focus:outline-none focus:ring-2 focus:ring-violet-400/50 sm:h-11 sm:w-11 dark:border-violet-400/45 dark:bg-[#171B3D] dark:text-[#F5F3FF] dark:shadow-[0_2px_12px_rgba(129,140,248,0.16)] dark:hover:border-violet-300/70 dark:hover:bg-[#1D234D]"
            >
              {theme === 'dark' ? (
                <Sun className="h-5 w-5 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5 text-indigo-700" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Sunset Hazur Sahib Hero + Authentication Panel */}
      <section className="relative flex min-h-[calc(100vh-4.25rem)] items-center overflow-hidden">
        {/* Exact user-provided sunset photograph of Takht Sri Hazur Sahib, Nanded */}
        <div
          role="img"
          aria-label={NANDED_ASSETS.landingHero.alt}
          data-testid="nanded-hero-background"
          className="absolute inset-0 bg-cover bg-no-repeat"
          style={{
            backgroundImage: `url('${NANDED_ASSETS.landingHero.src}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center 52%',
          }}
        />
        {/* Restraint: light directional readability gradient preserving natural sunset & dome vibrancy */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050817]/65 via-[#070B1E]/22 to-[#050817]/38"
        />
        {/* Soft seam transition only at bottom edge bridging sunset hero to night lower section */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-[#050817]"
        />

        <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 px-4 py-8 sm:px-8 sm:py-10 lg:grid-cols-12 lg:py-11">
          {/* Left 7 Cols: Prominent Gradient Branding + Exact Heading + Tagline */}
          <div className="space-y-5 text-[#F5F3FF] sm:space-y-6 lg:col-span-7 lg:-mt-3">
            {/* Bold, Vibrant MASTERmind AI Primary Identity */}
            <MastermindBrandLockup
              brandName={t.brand.name}
              size="hero"
              surface="dark"
              className="max-w-full"
            />

            {/* Exact Required Main Heading */}
            {language === 'en' ? (
              <h1 className="max-w-3xl font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] text-3xl font-extrabold leading-[1.12] tracking-tight text-[#F5F3FF] drop-shadow-[0_2px_16px_rgba(6,9,26,0.85)] sm:text-4xl lg:text-[2.85rem]">
                <span className="bg-gradient-to-r from-[#60A5FA] via-[#818CF8] to-[#C084FC] bg-clip-text text-transparent">
                  NANDED&apos;S INTELLIGENT
                </span>{' '}
                GRIEVANCE REDRESSAL PORTAL
              </h1>
            ) : (
              <h1 className="max-w-3xl font-['Noto_Sans_Devanagari','Plus_Jakarta_Sans',Inter,sans-serif] text-3xl font-extrabold leading-[1.3] tracking-normal text-[#F5F3FF] drop-shadow-[0_2px_16px_rgba(6,9,26,0.85)] sm:text-4xl sm:leading-[1.26] lg:text-[2.7rem]">
                {t.landing.heroHeadline}
              </h1>
            )}

            <p className="max-w-2xl text-base leading-relaxed text-[#E2E8F0] drop-shadow-[0_1px_8px_rgba(6,9,26,0.85)] sm:text-lg">
              {t.landing.heroSubtext}
            </p>

            {/* Official Tagline Pill */}
            <div className="max-w-xl rounded-2xl border border-indigo-300/30 bg-[#080D22]/65 px-5 py-3.5 shadow-lg backdrop-blur-md">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
                {t.brand.subtitle}
              </p>
              <p className="mt-1 text-sm font-medium text-[#F5F3FF] sm:text-base">
                “{t.brand.tagline}”
              </p>
            </div>

            <BackendStatusIndicator onAuthModeDetected={handleAuthModeDetected} />
          </div>

          {/* Right 5 Cols: Premium Glassmorphism Portal Sign-In Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-white/20 bg-[#080D22]/72 p-6 text-[#F5F3FF] shadow-[0_24px_60px_-15px_rgba(4,6,18,0.85)] backdrop-blur-xl transition-colors duration-200 hover:border-indigo-300/35 sm:p-7">
              <div className="flex items-center justify-center gap-3.5 border-b border-violet-400/25 pt-1 pb-5">
                <MastermindLogo className="h-12 w-12 shrink-0 drop-shadow-[0_4px_14px_rgba(56,189,248,0.28)]" />
                <h2 className="font-['Plus_Jakarta_Sans','Noto_Sans_Devanagari',Inter,sans-serif] text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.12)] sm:text-[1.65rem]">
                  {t.landing.authWelcome}
                </h2>
              </div>

              {/* Active Session Resume Prompt */}
              {(currentStaff || currentCitizen) && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-950/50 px-4 py-3 text-sm">
                  <span className="font-medium text-emerald-200">
                    {currentStaff
                      ? `${currentStaff.role} (${currentStaff.actorId})`
                      : citizenAuthKind === 'registered'
                        ? t.landing.activeRegisteredCitizenLabel
                        : t.landing.activeCitizenSessionLabel}
                  </span>
                  <button
                    type="button"
                    onClick={handleContinueExisting}
                    className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-sm font-bold text-[#0B1026] hover:bg-emerald-400"
                  >
                    {t.landing.enterPortalBtn}
                  </button>
                </div>
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-400/60 bg-rose-950/60 px-4 py-3 text-sm leading-relaxed text-rose-100"
                >
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="landing-role-select"
                    className="mb-1.5 block text-sm font-bold tracking-wide text-[#E2E8F0]"
                  >
                    {t.landing.roleSelectLabel}
                  </label>
                  <select
                    id="landing-role-select"
                    value={uiRole}
                    onChange={(e) => {
                      setUiRole(e.target.value as UiPresentationRole);
                      setErrorMessage(null);
                    }}
                    className="w-full rounded-xl border border-violet-400/35 bg-[#171B3D] px-4 py-3 text-sm font-medium leading-snug text-[#F5F3FF] focus:border-violet-300 focus:outline-none sm:text-[0.9375rem]"
                  >
                    <option value="CITIZEN">{t.landing.roles.CITIZEN}</option>
                    <option value="DEPARTMENT_OFFICER">{t.landing.roles.DEPARTMENT_OFFICER}</option>
                    <option value="DEPARTMENT_SUPERVISOR">{t.landing.roles.DEPARTMENT_SUPERVISOR}</option>
                    <option value="HUMAN_REVIEWER">{t.landing.roles.HUMAN_REVIEWER}</option>
                    <option value="DISTRICT_ADMIN">{t.landing.roles.DISTRICT_ADMIN}</option>
                  </select>
                </div>

                {(uiRole === 'DEPARTMENT_OFFICER' || uiRole === 'DEPARTMENT_SUPERVISOR') && (
                  <div>
                    <label
                      htmlFor="landing-dept-select"
                      className="mb-1.5 block text-sm font-bold tracking-wide text-[#E2E8F0]"
                    >
                      {t.auth.departmentLabel}
                    </label>
                    <select
                      id="landing-dept-select"
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                      className="w-full rounded-xl border border-violet-400/35 bg-[#171B3D] px-4 py-3 text-sm leading-snug text-[#F5F3FF] focus:border-violet-300 focus:outline-none sm:text-[0.9375rem]"
                    >
                      <option value="">{t.auth.departmentOptional}</option>
                      {departments.map((d) => (
                        <option key={d.department_id} value={d.department_id}>
                          {d.department_id} — {d.department_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="landing-identifier"
                    className="mb-1.5 block text-sm font-bold tracking-wide text-[#E2E8F0]"
                  >
                    {t.landing.emailOrUserLabel}
                  </label>
                  <input
                    id="landing-identifier"
                    type="text"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.landing.emailOrUserPlaceholder}
                    className="w-full rounded-xl border border-violet-400/35 bg-[#171B3D]/90 px-4 py-3 text-sm leading-snug text-[#F5F3FF] placeholder:text-sm placeholder:text-[#CBD5E1]/55 focus:border-violet-300 focus:outline-none sm:text-[0.9375rem]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="landing-password"
                    className="mb-1.5 block text-sm font-bold tracking-wide text-[#E2E8F0]"
                  >
                    {t.landing.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="landing-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t.landing.passwordPlaceholder}
                      className="w-full rounded-xl border border-violet-400/35 bg-[#171B3D]/90 py-3 pl-4 pr-11 text-sm leading-snug text-[#F5F3FF] placeholder:text-sm placeholder:text-[#CBD5E1]/55 focus:border-violet-300 focus:outline-none sm:text-[0.9375rem]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t.landing.hidePassword : t.landing.showPassword}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#D8DCEB]/80 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[1.125rem] w-[1.125rem]" />
                      ) : (
                        <Eye className="h-[1.125rem] w-[1.125rem]" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-0.5 text-[13px] leading-snug sm:text-sm">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-[#E2E8F0]/90">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 shrink-0 rounded accent-violet-400"
                    />
                    <span className="leading-snug">{t.landing.rememberMe}</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="shrink-0 font-bold text-violet-200 underline-offset-2 hover:text-violet-100 hover:underline"
                  >
                    {t.landing.forgotPasswordLink}
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={submitting || citizenBusy}
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#A78BFA] px-5 py-3 text-sm font-bold tracking-wide text-white shadow-lg shadow-indigo-500/25 transition duration-150 hover:brightness-110 disabled:opacity-60 sm:text-[0.9375rem]"
                >
                  <KeyRound className="h-[1.125rem] w-[1.125rem] shrink-0" />
                  <span>{submitting ? t.auth.submittingBtn : t.landing.loginBtn}</span>
                </button>
              </form>

              {uiRole === 'CITIZEN' && (
                <div className="mt-4 border-t border-white/15 pt-4">
                  <button
                    type="button"
                    disabled={citizenBusy}
                    onClick={() => void handleCitizenSessionStart()}
                    className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-5 py-3 text-sm font-bold tracking-wide text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50 sm:text-[0.9375rem]"
                  >
                    <UserCheck className="h-[1.125rem] w-[1.125rem] shrink-0" />
                    <span>{citizenBusy ? t.common.loading : t.landing.citizenSessionBtn}</span>
                  </button>
                </div>
              )}

              <div className="mt-4 border-t border-violet-400/20 pt-3.5 text-center text-sm leading-relaxed text-[#E2E8F0]/90">
                {t.landing.registerPrompt}{' '}
                <Link
                  to="/register"
                  className="font-bold text-amber-300 underline-offset-2 hover:text-amber-200 hover:underline"
                >
                  {t.landing.registerLink}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lower Informational Section with Illuminated Night Hazur Sahib Background */}
      <section className="relative overflow-hidden bg-[#050817] text-[#F5F3FF]">
        {/* Exact user-uploaded night photograph of Gurudwara Hazur Sahib */}
        <div
          role="img"
          aria-label={NANDED_ASSETS.landingNightSection.alt}
          data-testid="nanded-lower-background"
          className="absolute inset-0 bg-cover bg-no-repeat"
          style={{
            backgroundImage: `url('${NANDED_ASSETS.landingNightSection.src}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center 62%',
          }}
        />
        {/* Balanced semi-transparent dark navy overlay preserving night-time atmosphere & golden illumination */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050817]/85 via-[#070B1E]/28 to-[#050817]/48"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050817]/48 via-[#050817]/15 to-transparent"
        />

        <div className="relative z-10 mx-auto max-w-7xl space-y-8 px-4 py-16 sm:px-8 sm:py-20 lg:py-24">
          <div className="max-w-5xl space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F3D299] drop-shadow-[0_1px_6px_rgba(4,6,18,0.95)]">
              {t.portalHeroes.districtBadge}
            </p>
            {language === 'en' ? (
              <h2 className="text-balance text-xl font-bold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(4,6,18,0.95)] sm:text-2xl lg:text-[1.75rem]">
                One District. Many Voices.{' '}
                <span className="bg-gradient-to-r from-[#F3D299] via-[#E9D5FF] to-[#C4B5FD] bg-clip-text text-transparent">
                  One <span className="whitespace-nowrap">Responsive Administration.</span>
                </span>
              </h2>
            ) : (
              <h2 className="text-balance text-xl font-bold leading-[1.35] text-white drop-shadow-[0_2px_14px_rgba(4,6,18,0.95)] sm:text-2xl lg:text-[1.75rem]">
                {t.landing.infoTitle}
              </h2>
            )}
            <p className="max-w-3xl text-sm leading-relaxed text-[#EDE9FE]/95 drop-shadow-[0_2px_10px_rgba(4,6,18,0.95)] sm:text-base">
              {t.landing.infoBody}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                key: 'multilingual' as const,
                icon: <MultilingualAccessIcon className="h-7 w-7" />,
                title: t.landing.features.multilingualTitle,
                description: t.landing.features.multilingualDesc,
                iconFrame:
                  'border-[#38BDF8]/40 bg-gradient-to-br from-[#0F2747]/95 via-[#131C44]/95 to-[#1A1A48]/95 shadow-[0_0_20px_rgba(34,211,238,0.18)] group-hover:border-[#22D3EE]/70 group-hover:shadow-[0_0_26px_rgba(34,211,238,0.34)]',
              },
              {
                key: 'classification' as const,
                icon: <IntelligentClassificationIcon className="h-7 w-7" />,
                title: t.landing.features.classificationTitle,
                description: t.landing.features.classificationDesc,
                iconFrame:
                  'border-[#60A5FA]/40 bg-gradient-to-br from-[#14234D]/95 via-[#151A44]/95 to-[#23194D]/95 shadow-[0_0_20px_rgba(96,165,250,0.18)] group-hover:border-[#60A5FA]/70 group-hover:shadow-[0_0_26px_rgba(129,140,248,0.34)]',
              },
              {
                key: 'tracking' as const,
                icon: <TransparentTrackingIcon className="h-7 w-7" />,
                title: t.landing.features.trackingTitle,
                description: t.landing.features.trackingDesc,
                iconFrame:
                  'border-[#38BDF8]/40 bg-gradient-to-br from-[#11244A]/95 via-[#151C46]/95 to-[#1D1B4D]/95 shadow-[0_0_20px_rgba(56,189,248,0.18)] group-hover:border-[#7DD3FC]/70 group-hover:shadow-[0_0_26px_rgba(56,189,248,0.32)]',
              },
              {
                key: 'multiAgent' as const,
                icon: <MultiAgentCoordinationIcon className="h-7 w-7" />,
                title: t.landing.features.multiAgentTitle,
                description: t.landing.features.multiAgentDesc,
                iconFrame:
                  'border-[#818CF8]/45 bg-gradient-to-br from-[#17204D]/95 via-[#1A1846]/95 to-[#271B54]/95 shadow-[0_0_20px_rgba(129,140,248,0.2)] group-hover:border-[#A78BFA]/75 group-hover:shadow-[0_0_26px_rgba(167,139,250,0.35)]',
              },
              {
                key: 'oversight' as const,
                icon: <HumanOversightShieldIcon className="h-7 w-7" />,
                title: t.landing.features.oversightTitle,
                description: t.landing.features.oversightDesc,
                iconFrame:
                  'border-[#60A5FA]/40 bg-gradient-to-br from-[#13254B]/95 via-[#161B44]/95 to-[#221A4C]/95 shadow-[0_0_20px_rgba(96,165,250,0.18)] group-hover:border-[#7DD3FC]/70 group-hover:shadow-[0_0_26px_rgba(96,165,250,0.32)]',
              },
              {
                key: 'sla' as const,
                icon: <ProactiveSlaClockIcon className="h-7 w-7" />,
                title: t.landing.features.slaTitle,
                description: t.landing.features.slaDesc,
                iconFrame:
                  'border-[#A78BFA]/45 bg-gradient-to-br from-[#17214C]/95 via-[#1A1847]/95 to-[#291B56]/95 shadow-[0_0_20px_rgba(167,139,250,0.2)] group-hover:border-[#C4B5FD]/75 group-hover:shadow-[0_0_26px_rgba(167,139,250,0.35)]',
              },
            ].map((item) => (
              <article
                key={item.key}
                className="group flex h-full flex-col gap-4 rounded-2xl border border-[#A78BFA]/35 bg-gradient-to-br from-[#1B224B]/74 via-[#141A3D]/70 to-[#0D1330]/78 p-6 shadow-[0_14px_34px_-14px_rgba(5,8,24,0.82)] ring-1 ring-inset ring-white/10 backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-[#7DD3FC]/55 hover:from-[#222B5C]/84 hover:to-[#131A40]/86 hover:shadow-[0_20px_42px_-16px_rgba(56,189,248,0.24)]"
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition duration-200 group-hover:scale-105 ${item.iconFrame}`}
                  >
                    {item.icon}
                  </div>
                  <h3 className="text-base font-bold leading-snug tracking-tight text-white transition-colors group-hover:text-[#BAE6FD]">
                    {item.title}
                  </h3>
                </div>
                <p className="flex-1 text-sm leading-relaxed text-[#E2E8F0]/90">
                  {item.description}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveFeatureKey(item.key)}
                  aria-label={`${item.title} — ${t.landing.features.learnMoreLabel}`}
                  className="mt-1 inline-flex items-center gap-1 self-start text-xs font-bold tracking-wide text-[#F3D299] transition hover:text-white focus-visible:outline-2 focus-visible:outline-[#F3D299]"
                >
                  <span>{t.landing.features.learnMoreLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        </div>
      </section>

      <PortalInfoModal
        content={activeFeatureModal}
        closeLabel={t.footer.closeDialog}
        onClose={() => setActiveFeatureKey(null)}
      />

      <LandingGovFooter />
    </div>
  );
}
