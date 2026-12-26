import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchBackendHealthStatus,
  type BackendHealthLevel,
  type BackendHealthSnapshot,
} from '../../services/healthService';
import type { BackendAuthMode } from '../../types/grievance';

const POLL_INTERVAL_MS = 45_000;

interface BackendStatusIndicatorProps {
  onAuthModeDetected?: (mode: BackendAuthMode) => void;
  pollIntervalMs?: number;
}

export function BackendStatusIndicator({
  onAuthModeDetected,
  pollIntervalMs = POLL_INTERVAL_MS,
}: BackendStatusIndicatorProps) {
  const { language, t } = useLanguage();
  const detailsId = useId();
  const hs = t.healthStatus;

  const [snapshot, setSnapshot] = useState<BackendHealthSnapshot>({
    level: 'checking',
    scope: 'none',
    authMode: 'unknown',
    checkedAt: '',
  });
  const [lastOperationalAt, setLastOperationalAt] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(true);
  const [expanded, setExpanded] = useState(false);

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const onAuthModeRef = useRef(onAuthModeDetected);
  onAuthModeRef.current = onAuthModeDetected;

  const runHealthCheck = useCallback(async () => {
    if (inFlightRef.current || !mountedRef.current) return;
    inFlightRef.current = true;
    setIsRefreshing(true);

    try {
      const next = await fetchBackendHealthStatus();
      if (!mountedRef.current) return;
      setSnapshot(next);
      if (next.level === 'operational') {
        setLastOperationalAt(next.checkedAt);
      }
      if (next.authMode !== 'unknown') {
        onAuthModeRef.current?.(next.authMode);
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void runHealthCheck();

    const timer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void runHealthCheck();
      }
    }, pollIntervalMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void runHealthCheck();
      }
    };

    const onOnline = () => {
      void runHealthCheck();
    };

    const onOffline = () => {
      if (!mountedRef.current) return;
      setSnapshot((prev) => ({
        level: 'unavailable',
        scope: 'none',
        authMode: prev.authMode,
        checkedAt: new Date().toISOString(),
      }));
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pollIntervalMs, runHealthCheck]);

  const visualMap: Record<
    BackendHealthLevel,
    {
      containerClass: string;
      dotClass: string;
      textClass: string;
      label: string;
      description: string;
    }
  > = {
    checking: {
      containerClass:
        'border-slate-300/60 bg-white/90 text-slate-800 dark:border-indigo-300/30 dark:bg-[#080D22]/75 dark:text-[#E2E8F0]',
      dotClass: 'bg-slate-400 dark:bg-indigo-300',
      textClass: 'text-slate-700 dark:text-[#E2E8F0]',
      label: hs.checkingTitle,
      description: hs.checkingDesc,
    },
    operational: {
      containerClass:
        'border-emerald-400/55 bg-emerald-50/95 text-emerald-950 dark:border-emerald-400/45 dark:bg-[#061C1B]/80 dark:text-emerald-100',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-800 dark:text-emerald-200',
      label: hs.operationalTitle,
      description:
        snapshot.scope === 'readiness'
          ? hs.operationalReadinessDesc
          : hs.operationalLivenessDesc,
    },
    degraded: {
      containerClass:
        'border-amber-400/65 bg-amber-50/95 text-amber-950 dark:border-amber-400/50 dark:bg-[#231907]/82 dark:text-amber-100',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-800 dark:text-amber-200',
      label: hs.degradedTitle,
      description: hs.degradedDesc,
    },
    unavailable: {
      containerClass:
        'border-rose-400/65 bg-rose-50/95 text-rose-950 dark:border-rose-400/55 dark:bg-[#260912]/82 dark:text-rose-100',
      dotClass: 'bg-rose-500',
      textClass: 'text-rose-800 dark:text-rose-200',
      label: hs.unavailableTitle,
      description: hs.unavailableDesc,
    },
  };

  const ui = visualMap[snapshot.level];
  const localeCode = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
  const formatTime = (iso: string | null): string => {
    if (!iso) return hs.neverChecked;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return hs.neverChecked;
    return d.toLocaleTimeString(localeCode, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const renderIcon = () => {
    if (snapshot.level === 'checking') {
      return <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />;
    }
    if (snapshot.level === 'operational') {
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />;
    }
    if (snapshot.level === 'degraded') {
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />;
    }
    return <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />;
  };

  return (
    <section
      aria-label={hs.regionLabel}
      data-testid="backend-health-indicator"
      className={`max-w-xl rounded-2xl border px-4 py-2.5 shadow-md backdrop-blur-md transition-colors ${ui.containerClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${ui.dotClass}`} aria-hidden="true" />
          {renderIcon()}
          <span
            role="status"
            aria-live="polite"
            className={`text-xs font-bold tracking-wide sm:text-sm ${ui.textClass}`}
          >
            {ui.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void runHealthCheck()}
            disabled={isRefreshing}
            aria-label={hs.retryBtn}
            className="inline-flex items-center gap-1 rounded-lg border border-current/20 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-black/5 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-current dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isRefreshing ? hs.checkingBtn : hs.retryBtn}</span>
          </button>

          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-current/20 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-current dark:hover:bg-white/10"
          >
            <span>{expanded ? hs.detailsToggleHide : hs.detailsToggleShow}</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {expanded && (
        <div id={detailsId} className="mt-2.5 space-y-1.5 border-t border-current/15 pt-2.5 text-xs leading-relaxed">
          <p>{ui.description}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] opacity-85">
            <span>
              {hs.lastCheckedLabel}: {formatTime(snapshot.checkedAt || null)}
            </span>
            {lastOperationalAt && snapshot.level !== 'operational' && (
              <span>
                {hs.lastOperationalLabel}: {formatTime(lastOperationalAt)}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
