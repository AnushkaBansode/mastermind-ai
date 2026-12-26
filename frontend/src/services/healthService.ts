import { getApiBaseUrl } from './apiClient';
import type { BackendAuthMode, SystemReadinessResponse } from '../types/grievance';

export type BackendHealthLevel = 'checking' | 'operational' | 'degraded' | 'unavailable';

export interface BackendHealthSnapshot {
  level: BackendHealthLevel;
  scope: 'readiness' | 'liveness' | 'none';
  authMode: BackendAuthMode;
  checkedAt: string;
}

const DEFAULT_HEALTH_TIMEOUT_MS = 6000;

function normalizeAuthMode(raw: unknown): BackendAuthMode {
  if (raw === 'production') return 'production';
  if (raw === 'development') return 'development';
  return 'unknown';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function classifyReadinessPayload(
  httpOk: boolean,
  payload: Record<string, unknown>
): BackendHealthSnapshot | null {
  const statusVal = payload.status;
  const checks = payload.checks;
  if (
    (statusVal !== 'ready' && statusVal !== 'not_ready') ||
    !isPlainObject(checks) ||
    !isPlainObject(checks.database)
  ) {
    return null;
  }

  const typed = payload as unknown as SystemReadinessResponse;
  const authMode = normalizeAuthMode(typed.auth_mode);
  const dbStatus = typed.checks.database?.status;
  const masterStatus = typed.checks.master_data?.status;
  const checkpointerStatus = typed.checks.checkpointer?.status;
  const slaStatus = typed.checks.sla_model?.status;
  const ragStatus = typed.checks.rag_vector_store?.status;
  const schedulerErrors = Number(typed.checks.sla_scheduler?.errors ?? 0);

  if (!httpOk || statusVal === 'not_ready' || dbStatus === 'unavailable' || masterStatus === 'unavailable') {
    return {
      level: 'unavailable',
      scope: 'readiness',
      authMode,
      checkedAt: new Date().toISOString(),
    };
  }

  const degradedSignals = [
    dbStatus === 'degraded',
    masterStatus === 'degraded',
    slaStatus !== undefined && slaStatus !== 'ready',
    ragStatus !== undefined && ragStatus !== 'ready',
    checkpointerStatus !== undefined &&
      checkpointerStatus !== 'ready' &&
      checkpointerStatus !== 'in_memory_dev',
    schedulerErrors > 0,
  ];

  return {
    level: degradedSignals.some(Boolean) ? 'degraded' : 'operational',
    scope: 'readiness',
    authMode,
    checkedAt: new Date().toISOString(),
  };
}

function classifyLivenessPayload(
  httpOk: boolean,
  payload: Record<string, unknown>
): BackendHealthSnapshot | null {
  const statusVal = payload.status;
  if (typeof statusVal !== 'string') return null;

  const authMode = normalizeAuthMode(payload.auth_mode);
  if (!httpOk || statusVal === 'unavailable') {
    return {
      level: 'unavailable',
      scope: 'liveness',
      authMode,
      checkedAt: new Date().toISOString(),
    };
  }
  if (statusVal === 'degraded') {
    return {
      level: 'degraded',
      scope: 'liveness',
      authMode,
      checkedAt: new Date().toISOString(),
    };
  }
  if (statusVal === 'ok') {
    return {
      level: 'operational',
      scope: 'liveness',
      authMode,
      checkedAt: new Date().toISOString(),
    };
  }
  return {
    level: 'unavailable',
    scope: 'none',
    authMode,
    checkedAt: new Date().toISOString(),
  };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; data: unknown } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return { ok: false, status: response.status, data: null };
    }
    return { ok: response.ok, status: response.status, data };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchBackendHealthStatus(
  timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS
): Promise<BackendHealthSnapshot> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      level: 'unavailable',
      scope: 'none',
      authMode: 'unknown',
      checkedAt: new Date().toISOString(),
    };
  }

  const baseUrl = getApiBaseUrl();
  const readyRes = await fetchJsonWithTimeout(`${baseUrl}/api/health/ready`, timeoutMs);
  if (readyRes === null) {
    return {
      level: 'unavailable',
      scope: 'none',
      authMode: 'unknown',
      checkedAt: new Date().toISOString(),
    };
  }

  if (isPlainObject(readyRes.data)) {
    const readiness = classifyReadinessPayload(readyRes.ok, readyRes.data);
    if (readiness) {
      return readiness;
    }
    // Unexpected non-readiness object on /api/health/ready -> check liveness before declaring operational
    if (readyRes.status >= 400 && readyRes.status !== 404 && readyRes.status !== 501) {
      return {
        level: 'unavailable',
        scope: 'none',
        authMode: normalizeAuthMode(readyRes.data.auth_mode),
        checkedAt: new Date().toISOString(),
      };
    }
  } else if (readyRes.data === null || (readyRes.status !== 404 && readyRes.status !== 501 && !readyRes.ok)) {
    // Malformed JSON or HTTP failure on /api/health/ready must report unavailable
    return {
      level: 'unavailable',
      scope: 'none',
      authMode: 'unknown',
      checkedAt: new Date().toISOString(),
    };
  }

  // Fallback only on 404/501 or catch-all test mock arrays returning non-readiness shape
  const liveRes = await fetchJsonWithTimeout(`${baseUrl}/api/health`, timeoutMs);
  if (liveRes === null || !isPlainObject(liveRes.data)) {
    return {
      level: 'unavailable',
      scope: 'none',
      authMode: 'unknown',
      checkedAt: new Date().toISOString(),
    };
  }

  return (
    classifyLivenessPayload(liveRes.ok, liveRes.data) ?? {
      level: 'unavailable',
      scope: 'none',
      authMode: normalizeAuthMode(liveRes.data.auth_mode),
      checkedAt: new Date().toISOString(),
    }
  );
}
