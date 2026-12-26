import type { ActorIdentity, ActorType, BackendAuthMode, StaffRole } from '../types/grievance';

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000';
const CITIZEN_AUTH_STORAGE_KEY = 'mastermind_citizen_auth';
const ROLE_AUTH_STORAGE_PREFIX = 'mastermind_role_auth_';
const ROLE_META_STORAGE_PREFIX = 'mastermind_role_meta_';
const ACTIVE_INTAKE_REQUEST_KEY = 'mastermind_active_intake_request_id';
const LAST_PUBLIC_REFERENCE_KEY = 'mastermind_last_public_reference';

export const STAFF_AUTH_REQUIRED_EVENT = 'mastermind:staff-auth-required';
export const STAFF_AUTH_CHANGED_EVENT = 'mastermind:staff-auth-changed';

interface StoredCitizenAuth {
  actorId: string;
  sessionId: string;
  accessToken?: string;
}

export interface StoredStaffSession {
  role: StaffRole;
  actorId: string;
  departmentId?: string | null;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (configured && configured.trim().length > 0 ? configured : DEFAULT_BASE_URL).replace(/\/+$/, '');
}

export function isDemoPreviewEnabled(): boolean {
  const raw = import.meta.env.VITE_DEMO_PREVIEW_MODE as string | undefined;
  if (raw === 'false') return false;
  return true;
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export function shouldFallbackToPreview(error: unknown): boolean {
  return isDemoPreviewEnabled() && !(error instanceof ApiError);
}

function safeReadSessionStorage(key: string): string | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteSessionStorage(key: string, value: string | null): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota/privacy restrictions cleanly
  }
}

function generateIdSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getActiveIntakeRequestId(): string | null {
  return safeReadSessionStorage(ACTIVE_INTAKE_REQUEST_KEY);
}

export function setActiveIntakeRequestId(requestId: string | null): void {
  safeWriteSessionStorage(ACTIVE_INTAKE_REQUEST_KEY, requestId);
}

export function getLastPublicReference(): string | null {
  return safeReadSessionStorage(LAST_PUBLIC_REFERENCE_KEY);
}

export function setLastPublicReference(ref: string | null): void {
  safeWriteSessionStorage(LAST_PUBLIC_REFERENCE_KEY, ref);
}

export function clearCitizenAuthToken(): void {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as StoredCitizenAuth;
    safeWriteSessionStorage(
      CITIZEN_AUTH_STORAGE_KEY,
      JSON.stringify({ actorId: parsed.actorId, sessionId: parsed.sessionId })
    );
  } catch {
    safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, null);
  }
}

export function clearRoleAuthToken(actorType: ActorType): void {
  if (actorType === 'CITIZEN') {
    clearCitizenAuthToken();
    return;
  }
  safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${actorType}`, null);
  safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${actorType}`, null);
}

export function getCachedStaffSession(role: StaffRole): StoredStaffSession | null {
  const token = safeReadSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${role}`);
  if (!token) return null;
  const rawMeta = safeReadSessionStorage(`${ROLE_META_STORAGE_PREFIX}${role}`);
  if (rawMeta) {
    try {
      const parsed = JSON.parse(rawMeta) as StoredStaffSession;
      if (parsed.actorId) return parsed;
    } catch {
      // Fallback to minimal session label
    }
  }
  return { role, actorId: role.toLowerCase() };
}

export function getAnyCachedStaffSession(): StoredStaffSession | null {
  for (const role of ['SUPERVISOR', 'HUMAN_REVIEWER', 'OFFICER'] as StaffRole[]) {
    const found = getCachedStaffSession(role);
    if (found) return found;
  }
  return null;
}

export function getCachedCitizenAuth(): StoredCitizenAuth | null {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredCitizenAuth;
    if (parsed.accessToken && parsed.actorId && parsed.sessionId) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export const CITIZEN_AUTH_CHANGED_EVENT = 'mastermind:citizen-auth-changed';

export function getActiveStoredAuth(): { role: Exclude<ActorType, 'AI_SYSTEM'>; token: string; actorId: string; sessionId?: string | null; departmentId?: string | null } | null {
  // Check staff sessions first, then citizen session (mutually exclusive on sign-in)
  for (const role of ['SUPERVISOR', 'HUMAN_REVIEWER', 'OFFICER'] as StaffRole[]) {
    const token = safeReadSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${role}`);
    if (token) {
      const meta = getCachedStaffSession(role);
      return {
        role,
        token,
        actorId: meta?.actorId ?? role.toLowerCase(),
        departmentId: meta?.departmentId ?? null,
      };
    }
  }
  const citizen = getCachedCitizenAuth();
  if (citizen?.accessToken) {
    return {
      role: 'CITIZEN',
      token: citizen.accessToken,
      actorId: citizen.actorId,
      sessionId: citizen.sessionId,
    };
  }
  return null;
}

export function clearAllAuthSessions(): void {
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, null);
  for (const r of ['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER'] as StaffRole[]) {
    safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${r}`, null);
    safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${r}`, null);
  }
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
  notifyWindowEvent(CITIZEN_AUTH_CHANGED_EVENT, null);
}

export async function getAuthenticatedActor(role: ActorType): Promise<ActorIdentity | null> {
  let token: string | null = null;
  if (role === 'CITIZEN') {
    token = getCachedCitizenAuth()?.accessToken ?? null;
  } else {
    token = safeReadSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${role}`);
  }
  if (!token) return null;
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
      clearRoleAuthToken(role);
      return null;
    }
    if (!response.ok) return null;
    return (await response.json()) as ActorIdentity;
  } catch {
    return null;
  }
}

function notifyWindowEvent(name: string, detail?: unknown): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {
    // Ignore non-DOM test environments cleanly
  }
}

export async function loginStaffAccount(params: {
  role: StaffRole;
  username: string;
  password: string;
  departmentId?: string | null;
}): Promise<StoredStaffSession> {
  const response = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: params.role,
      username: params.username.trim(),
      password: params.password,
      department_id: params.departmentId ?? null,
    }),
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const tokenPayload = (await response.json()) as {
    access_token: string;
    actor_type: StaffRole;
    actor_id: string;
    department_id?: string | null;
  };
  const session: StoredStaffSession = {
    role: tokenPayload.actor_type,
    actorId: tokenPayload.actor_id,
    departmentId: tokenPayload.department_id ?? null,
  };
  safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${session.role}`, tokenPayload.access_token);
  safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${session.role}`, JSON.stringify(session));
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, session);
  return session;
}

export function logoutStaffAccount(role?: StaffRole): void {
  const roles: StaffRole[] = role ? [role] : ['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER'];
  for (const r of roles) {
    clearRoleAuthToken(r);
  }
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
}

function getOrCreateCitizenIdentity(): StoredCitizenAuth {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as StoredCitizenAuth;
      if (parsed.actorId && parsed.sessionId) {
        return parsed;
      }
    } catch {
      // Regenerate below if malformed
    }
  }
  const suffix = generateIdSuffix();
  const created: StoredCitizenAuth = {
    actorId: `cit-${suffix}`,
    sessionId: `sess-${suffix}`,
  };
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, JSON.stringify(created));
  return created;
}

export async function ensureCitizenAuthToken(forceRefresh = false): Promise<string> {
  const identity = getOrCreateCitizenIdentity();
  if (!forceRefresh && identity.accessToken) {
    return identity.accessToken;
  }

  let response = await fetch(`${getApiBaseUrl()}/api/auth/citizen-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });

  // Backwards compatibility only when /api/auth/citizen-session is absent (e.g. legacy dev mocks)
  if (response.status === 404) {
    response = await fetch(`${getApiBaseUrl()}/api/auth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actor_type: 'CITIZEN',
        actor_id: identity.actorId,
        session_id: identity.sessionId,
      }),
    });
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const tokenPayload = (await response.json()) as {
    access_token: string;
    actor_id?: string;
    session_id?: string | null;
  };
  const updated: StoredCitizenAuth = {
    actorId: tokenPayload.actor_id || identity.actorId,
    sessionId: tokenPayload.session_id || identity.sessionId,
    accessToken: tokenPayload.access_token,
  };
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, JSON.stringify(updated));
  return tokenPayload.access_token;
}

export async function ensureRoleAuthToken(
  actorType: ActorType,
  forceRefresh = false
): Promise<string> {
  if (actorType === 'CITIZEN') {
    return ensureCitizenAuthToken(forceRefresh);
  }

  const storageKey = `${ROLE_AUTH_STORAGE_PREFIX}${actorType}`;
  if (!forceRefresh) {
    const cached = safeReadSessionStorage(storageKey);
    if (cached) return cached;
  }

  const actorIdMap: Record<Exclude<ActorType, 'CITIZEN'>, string> = {
    OFFICER: 'officer_console_ui',
    SUPERVISOR: 'supervisor_console_ui',
    HUMAN_REVIEWER: 'human_reviewer_ui',
    AI_SYSTEM: 'ai_system_ui',
  };

  const response = await fetch(`${getApiBaseUrl()}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      actor_type: actorType,
      actor_id: actorIdMap[actorType],
    }),
  });

  if (response.status === 403 && actorType !== 'AI_SYSTEM') {
    notifyWindowEvent(STAFF_AUTH_REQUIRED_EVENT, { role: actorType });
    throw new ApiError(401, 'Staff authentication is required in production mode.');
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const tokenPayload = (await response.json()) as { access_token: string };
  safeWriteSessionStorage(storageKey, tokenPayload.access_token);
  return tokenPayload.access_token;
}

export interface RequestOptions extends RequestInit {
  idempotencyKey?: string;
  requiresAuth?: boolean;
  authRole?: ActorType;
}

export async function checkBackendHealth(): Promise<boolean> {
  const mode = await getBackendAuthMode();
  return mode === 'development' || mode === 'production';
}

export async function getBackendAuthMode(): Promise<BackendAuthMode> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/health`);
    if (!response.ok) return 'unknown';
    const payload = (await response.json()) as { status?: string; auth_mode?: string };
    if (payload.status !== 'ok') return 'unknown';
    return payload.auth_mode === 'production' ? 'production' : 'development';
  } catch {
    return 'unknown';
  }
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let detail = `HTTP ${response.status}`;
  try {
    const payload = (await response.json()) as { detail?: string; message?: string };
    detail = payload.detail ?? payload.message ?? detail;
  } catch {
    // Keep fallback status detail
  }
  return new ApiError(response.status, detail);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const { idempotencyKey, requiresAuth, authRole = 'CITIZEN', ...fetchOptions } = options;

  const buildHeaders = async (forceRefreshToken = false): Promise<Headers> => {
    const headers = new Headers(fetchOptions.headers);
    if (!(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (idempotencyKey) {
      headers.set('Idempotency-Key', idempotencyKey);
    }
    if (requiresAuth && !headers.has('Authorization')) {
      const token = await ensureRoleAuthToken(authRole, forceRefreshToken);
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  let response = await fetch(url, {
    ...fetchOptions,
    headers: await buildHeaders(false),
  });

  if (response.status === 401 && requiresAuth) {
    clearRoleAuthToken(authRole);
    response = await fetch(url, {
      ...fetchOptions,
      headers: await buildHeaders(true),
    });
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as T;
}
