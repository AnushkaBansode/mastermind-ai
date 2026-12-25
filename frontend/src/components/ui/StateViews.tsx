import { AlertTriangle, Info, Lock, RefreshCw } from 'lucide-react';
import { DiamondStar } from '../common/CelestialDecor';
import { useLanguage } from '../../context/LanguageContext';

export function LoadingSkeleton({ variant = 'cards' }: { variant?: 'cards' | 'table' | 'detail' }) {
  if (variant === 'table') {
    return (
      <div className="midnights-card rounded-2xl p-5 space-y-3" aria-busy="true" aria-label="Loading">
        <div className="h-5 w-48 rounded-lg bg-indigo-200/50 dark:bg-violet-400/15 animate-skeleton" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-11 w-full rounded-xl bg-indigo-100/70 dark:bg-violet-400/10 animate-skeleton"
            />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading">
        <div className="midnights-card rounded-2xl p-6 space-y-3">
          <div className="h-6 w-64 rounded-lg bg-indigo-200/50 dark:bg-violet-400/15 animate-skeleton" />
          <div className="h-4 w-full rounded-lg bg-indigo-100/70 dark:bg-violet-400/10 animate-skeleton" />
          <div className="h-4 w-4/5 rounded-lg bg-indigo-100/70 dark:bg-violet-400/10 animate-skeleton" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-44 midnights-card rounded-2xl p-5 animate-skeleton" />
          <div className="h-44 midnights-card rounded-2xl p-5 animate-skeleton" />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="midnights-card rounded-2xl p-5 space-y-3">
          <div className="h-3.5 w-24 rounded bg-indigo-200/50 dark:bg-violet-400/15 animate-skeleton" />
          <div className="h-7 w-16 rounded-lg bg-indigo-200/60 dark:bg-violet-400/20 animate-skeleton" />
          <div className="h-3 w-36 rounded bg-indigo-100/70 dark:bg-violet-400/10 animate-skeleton" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, description, actionLabel, onAction }: EmptyStateProps) {
  return (
    <div className="midnights-card rounded-2xl border-dashed p-8 text-center">
      <div className="mx-auto flex max-w-md flex-col items-center gap-2.5">
        <span className="inline-flex items-center gap-1.5 text-violet-500 dark:text-violet-300">
          <DiamondStar className="h-3 w-3" />
          <DiamondStar className="h-4 w-4" />
          <DiamondStar className="h-3 w-3" />
        </span>
        <h3 className="text-base font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{title}</h3>
        {description && (
          <p className="text-sm text-slate-600 dark:text-[#D8DCEB]/80">{description}</p>
        )}
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 dark:bg-violet-500 dark:hover:bg-violet-400 dark:text-[#0B1026]"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  onSignIn?: () => void;
  isAuthError?: boolean;
}

export function ErrorState({ message, onRetry, onSignIn, isAuthError = false }: ErrorStateProps) {
  const { t } = useLanguage();
  return (
    <div
      role="alert"
      className="midnights-card rounded-2xl border-rose-300/80 bg-rose-50/75 p-5 text-sm text-rose-900 dark:border-rose-400/35 dark:bg-rose-950/30 dark:text-rose-100"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          {isAuthError ? (
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-300" />
          )}
          <div>
            <p className="font-semibold">
              {isAuthError ? t.auth.productionNotice : t.ui.endpointUnavailable}
            </p>
            <p className="mt-1 text-xs opacity-90">{message}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onSignIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-xl bg-[#0B1026] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#171B3D] dark:bg-violet-500 dark:text-[#0B1026] dark:hover:bg-violet-400"
            >
              {t.auth.openSignInBtn}
            </button>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-white dark:border-rose-400/30 dark:bg-[#0B1026]/80 dark:text-rose-200"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.common.retry}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function UnavailableBanner({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="midnights-subcard rounded-2xl border border-indigo-200/80 p-4 text-xs dark:border-violet-400/25">
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-violet-300" />
        <div>
          <p className="font-semibold text-[#0B1026] dark:text-[#F5F3FF]">{title}</p>
          <p className="mt-1 text-slate-600 dark:text-[#D8DCEB]/80">{detail}</p>
        </div>
      </div>
    </div>
  );
}
