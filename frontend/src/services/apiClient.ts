import type {
  ActorType,
  BackendAuthMode,
  PortalId,
  StaffRole,
  SupportedLanguage,
  UiPresentationRole,
} from '../types/grievance';

const LANGUAGE_STORAGE_KEY = 'mastermind_lang';

export function normalizeLanguageHint(raw: unknown): SupportedLanguage {
  if (raw === 'en' || raw === 'mr' || raw === 'hi') {
    return raw;
  }
  return 'en';
}

export function getStoredLanguageHint(): SupportedLanguage {
  if (typeof window === 'undefined' || !window.localStorage) return 'en';
  try {
    return normalizeLanguageHint(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return 'en';
  }
}

const DEFAULT_BASE_URL = 'http://127.0.0.1:8000';
const CITIZEN_AUTH_STORAGE_KEY = 'mastermind_citizen_auth';
const CITIZEN_REFS_STORAGE_PREFIX = 'mastermind_citizen_refs_';
const ROLE_AUTH_STORAGE_PREFIX = 'mastermind_role_auth_';
const ROLE_META_STORAGE_PREFIX = 'mastermind_role_meta_';
const LOGIN_HINT_STORAGE_KEY = 'mastermind_login_hint';
const ACTIVE_INTAKE_REQUEST_KEY = 'mastermind_active_intake_request_id';
const LAST_PUBLIC_REFERENCE_KEY = 'mastermind_last_public_reference';

export const STAFF_AUTH_REQUIRED_EVENT = 'mastermind:staff-auth-required';
export const STAFF_AUTH_CHANGED_EVENT = 'mastermind:staff-auth-changed';

export const PORTAL_ALLOWED_ROLES: Record<PortalId, Array<StaffRole | 'CITIZEN'>> = {
  citizen: ['CITIZEN', 'OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER'],
  officer: ['OFFICER', 'SUPERVISOR'],
  department: ['OFFICER', 'SUPERVISOR'],
  'human-review': ['HUMAN_REVIEWER', 'SUPERVISOR'],
  admin: ['SUPERVISOR'],
};

interface StoredCitizenAuth {
  actorId: string;
  sessionId: string;
  accessToken?: string;
  authKind?: 'anonymous' | 'registered';
  preferredLanguage?: SupportedLanguage | null;
}

export interface StoredStaffSession {
  role: StaffRole;
  actorId: string;
  departmentId?: string | null;
  sessionId?: string | null;
  preferredPortal?: PortalId;
}

export interface StoredLoginHint {
  identifier: string;
  uiRole: UiPresentationRole;
}

export function saveLoginHint(hint: StoredLoginHint | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!hint) {
      window.localStorage.removeItem(LOGIN_HINT_STORAGE_KEY);
    } else {
      // Security: store ONLY non-secret identifier and UI role hint; never persist passwords or tokens
      window.localStorage.setItem(
        LOGIN_HINT_STORAGE_KEY,
        JSON.stringify({ identifier: hint.identifier, uiRole: hint.uiRole })
      );
    }
  } catch {
    // Ignore storage unavailability cleanly
  }
}

export function getLoginHint(): StoredLoginHint | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(LOGIN_HINT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLoginHint>;
    if (typeof parsed.identifier === 'string' && typeof parsed.uiRole === 'string') {
      return {
        identifier: parsed.identifier,
        uiRole: parsed.uiRole as UiPresentationRole,
      };
    }
    return null;
  } catch {
    return null;
  }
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

function getCitizenRefsStorageKey(): string {
  const identity = getOrCreateCitizenIdentity();
  return `${CITIZEN_REFS_STORAGE_PREFIX}${identity.sessionId}`;
}

export function getSavedCitizenReferences(): string[] {
  const raw = safeReadSessionStorage(getCitizenRefsStorageKey());
  if (!raw) {
    const last = getLastPublicReference();
    return last ? [last] : [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    const last = getLastPublicReference();
    if (last && !cleaned.includes(last)) cleaned.unshift(last);
    return Array.from(new Set(cleaned));
  } catch {
    return [];
  }
}

export function saveCitizenReference(publicReference: string): void {
  const trimmed = publicReference.trim();
  if (!trimmed) return;
  setLastPublicReference(trimmed);
  const existing = getSavedCitizenReferences().filter((item) => item !== trimmed);
  const updated = [trimmed, ...existing].slice(0, 50);
  safeWriteSessionStorage(getCitizenRefsStorageKey(), JSON.stringify(updated));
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
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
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

export function getExplicitStaffSession(): StoredStaffSession | null {
  for (const role of ['SUPERVISOR', 'HUMAN_REVIEWER', 'OFFICER'] as StaffRole[]) {
    const token = safeReadSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${role}`);
    const rawMeta = safeReadSessionStorage(`${ROLE_META_STORAGE_PREFIX}${role}`);
    if (token && rawMeta) {
      try {
        const parsed = JSON.parse(rawMeta) as StoredStaffSession;
        if (parsed.actorId) return parsed;
      } catch {
        // Ignore malformed meta
      }
    }
  }
  return null;
}

export function getAnyCachedStaffSession(): StoredStaffSession | null {
  const explicit = getExplicitStaffSession();
  if (explicit) return explicit;
  for (const role of ['SUPERVISOR', 'HUMAN_REVIEWER', 'OFFICER'] as StaffRole[]) {
    const found = getCachedStaffSession(role);
    if (found) return found;
  }
  return null;
}

export function getEffectiveStaffRole(
  preferredOrder: StaffRole[] = ['SUPERVISOR', 'OFFICER', 'HUMAN_REVIEWER']
): StaffRole {
  const explicit = getExplicitStaffSession();
  if (explicit && preferredOrder.includes(explicit.role)) {
    return explicit.role;
  }
  return preferredOrder[0];
}

export function hasActiveCitizenSession(): boolean {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as StoredCitizenAuth;
    return Boolean(parsed.accessToken && parsed.sessionId);
  } catch {
    return false;
  }
}

export function getCitizenSessionDisplay(): string | null {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredCitizenAuth;
    return parsed.accessToken ? parsed.actorId : null;
  } catch {
    return null;
  }
}

export function getCitizenAuthKind(): 'anonymous' | 'registered' | null {
  const raw = safeReadSessionStorage(CITIZEN_AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredCitizenAuth;
    if (!parsed.accessToken || !parsed.sessionId) return null;
    if (parsed.authKind === 'registered' || parsed.actorId.startsWith('cit-reg-')) {
      return 'registered';
    }
    return 'anonymous';
  } catch {
    return null;
  }
}

export function startPreviewCitizenSession(): void {
  const suffix = generateIdSuffix();
  const preview: StoredCitizenAuth = {
    actorId: `cit-preview-${suffix.slice(0, 8)}`,
    sessionId: `sess-preview-${suffix.slice(0, 8)}`,
    accessToken: 'preview-offline-session',
  };
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, JSON.stringify(preview));
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
}

export function logoutAllSessions(): void {
  clearCitizenAuthToken();
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, null);
  logoutStaffAccount();
}

export function canRoleAccessPortal(
  session: StoredStaffSession | null,
  portal: PortalId,
  citizenAuthenticated = hasActiveCitizenSession()
): boolean {
  if (session) {
    return PORTAL_ALLOWED_ROLES[portal].includes(session.role);
  }
  if (citizenAuthenticated) {
    return PORTAL_ALLOWED_ROLES[portal].includes('CITIZEN');
  }
  return false;
}

export function isAnySessionAuthenticated(): boolean {
  return Boolean(getExplicitStaffSession() || hasActiveCitizenSession());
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
  preferredPortal?: PortalId;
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
    access_token?: string;
    actor_type: ActorType;
    actor_id: string;
    department_id?: string | null;
    session_id?: string | null;
  };
  if (typeof tokenPayload?.access_token !== 'string' || !tokenPayload.access_token.trim()) {
    throw new ApiError(502, 'Invalid authentication token response.');
  }
  if (
    tokenPayload.actor_type !== 'OFFICER' &&
    tokenPayload.actor_type !== 'SUPERVISOR' &&
    tokenPayload.actor_type !== 'HUMAN_REVIEWER'
  ) {
    throw new ApiError(403, 'Staff login cannot authenticate non-staff roles.');
  }

  let verifiedRole: StaffRole = tokenPayload.actor_type;
  let verifiedActorId = tokenPayload.actor_id;
  let verifiedDepartmentId = tokenPayload.department_id ?? null;
  let verifiedSessionId = tokenPayload.session_id ?? null;

  // Verify identity with backend /api/auth/me where available
  try {
    const meResp = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    });
    if (meResp.status === 401 || meResp.status === 403) {
      throw new ApiError(meResp.status, 'Authenticated staff token could not be verified.');
    }
    if (meResp.ok) {
      const me = (await meResp.json()) as {
        actor_type?: ActorType;
        actor_id?: string;
        department_id?: string | null;
        session_id?: string | null;
      };
      if (me.actor_type && me.actor_type !== tokenPayload.actor_type) {
        throw new ApiError(403, 'Verified identity role mismatch.');
      }
      if (me.actor_type === 'OFFICER' || me.actor_type === 'SUPERVISOR' || me.actor_type === 'HUMAN_REVIEWER') {
        verifiedRole = me.actor_type;
      }
      if (typeof me.actor_id === 'string' && me.actor_id.trim()) {
        verifiedActorId = me.actor_id;
      }
      if (me.department_id !== undefined) {
        verifiedDepartmentId = me.department_id ?? null;
      }
      if (me.session_id !== undefined) {
        verifiedSessionId = me.session_id ?? null;
      }
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
  }

  // Clear previous staff sessions before persisting the verified new role
  for (const r of ['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER'] as StaffRole[]) {
    safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${r}`, null);
    safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${r}`, null);
  }

  const session: StoredStaffSession = {
    role: verifiedRole,
    actorId: verifiedActorId,
    departmentId: verifiedDepartmentId,
    sessionId: verifiedSessionId,
    preferredPortal: params.preferredPortal,
  };
  safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${session.role}`, tokenPayload.access_token);
  safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${session.role}`, JSON.stringify(session));
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, session);
  return session;
}

export async function restoreStaffSessionFromBackend(): Promise<StoredStaffSession | null> {
  const cached = getExplicitStaffSession();
  if (!cached) return null;
  const token = safeReadSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${cached.role}`);
  if (!token) return null;

  try {
    const meResp = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (meResp.status === 401 || meResp.status === 403) {
      logoutStaffAccount();
      return null;
    }
    if (!meResp.ok) {
      return cached;
    }
    const me = (await meResp.json()) as {
      actor_type?: ActorType;
      actor_id?: string;
      department_id?: string | null;
      session_id?: string | null;
    };
    if (
      (me.actor_type === 'OFFICER' || me.actor_type === 'SUPERVISOR' || me.actor_type === 'HUMAN_REVIEWER') &&
      typeof me.actor_id === 'string' &&
      me.actor_id.trim()
    ) {
      const refreshed: StoredStaffSession = {
        role: me.actor_type,
        actorId: me.actor_id,
        departmentId: me.department_id ?? cached.departmentId ?? null,
        sessionId: me.session_id ?? cached.sessionId ?? null,
        preferredPortal: cached.preferredPortal,
      };
      safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${refreshed.role}`, JSON.stringify(refreshed));
      notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, refreshed);
      return refreshed;
    }
  } catch {
    // Preserve cached session if offline / mock fallback is handling health checks
  }
  return cached;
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

export async function ensureCitizenAuthToken(
  forceRefresh = false,
  languageHint?: SupportedLanguage
): Promise<string> {
  const identity = getOrCreateCitizenIdentity();
  if (!forceRefresh && identity.accessToken) {
    return identity.accessToken;
  }

  const resolvedLanguageHint = normalizeLanguageHint(languageHint ?? getStoredLanguageHint());

  let response = await fetch(`${getApiBaseUrl()}/api/auth/citizen-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language_hint: resolvedLanguageHint }),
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
    authKind: 'anonymous',
  };
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, JSON.stringify(updated));
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
  return tokenPayload.access_token;
}

export async function loginCitizenAccount(params: {
  email: string;
  password: string;
  languageHint?: SupportedLanguage;
}): Promise<{
  actorId: string;
  sessionId: string;
  authKind: 'registered';
  preferredLanguage?: SupportedLanguage | null;
}> {
  const resolvedLanguageHint = normalizeLanguageHint(params.languageHint ?? getStoredLanguageHint());
  const response = await fetch(`${getApiBaseUrl()}/api/auth/citizen-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim().toLowerCase(),
      password: params.password,
      language_hint: resolvedLanguageHint,
    }),
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const tokenPayload = (await response.json()) as {
    access_token: string;
    actor_type: ActorType;
    actor_id: string;
    session_id?: string | null;
    auth_kind?: 'anonymous' | 'registered' | null;
    preferred_language?: SupportedLanguage | null;
  };

  if (tokenPayload.actor_type !== 'CITIZEN' || !tokenPayload.session_id) {
    throw new ApiError(403, 'Verified identity must belong exclusively to CITIZEN role.');
  }

  // Verify token claims via /api/auth/me where available
  try {
    const meResp = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    });
    if (meResp.ok) {
      const me = (await meResp.json()) as { actor_type?: ActorType };
      if (me.actor_type && me.actor_type !== 'CITIZEN') {
        throw new ApiError(403, 'Verified identity role mismatch.');
      }
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
  }

  // Ensure no privileged staff session remains active when signing in as a citizen
  for (const r of ['OFFICER', 'SUPERVISOR', 'HUMAN_REVIEWER'] as StaffRole[]) {
    safeWriteSessionStorage(`${ROLE_AUTH_STORAGE_PREFIX}${r}`, null);
    safeWriteSessionStorage(`${ROLE_META_STORAGE_PREFIX}${r}`, null);
  }

  const stored: StoredCitizenAuth = {
    actorId: tokenPayload.actor_id,
    sessionId: tokenPayload.session_id,
    accessToken: tokenPayload.access_token,
    authKind: 'registered',
    preferredLanguage: tokenPayload.preferred_language ?? resolvedLanguageHint,
  };
  safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, JSON.stringify(stored));
  notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);

  return {
    actorId: stored.actorId,
    sessionId: stored.sessionId,
    authKind: 'registered',
    preferredLanguage: stored.preferredLanguage,
  };
}

export async function ensureRoleAuthToken(
  actorType: ActorType,
  forceRefresh = false
): Promise<string> {
  if (actorType === 'CITIZEN') {
    if (forceRefresh && getCitizenAuthKind() === 'registered') {
      // Never silently downgrade an expired registered citizen account to an anonymous session
      safeWriteSessionStorage(CITIZEN_AUTH_STORAGE_KEY, null);
      notifyWindowEvent(STAFF_AUTH_CHANGED_EVENT, null);
      throw new ApiError(401, 'Your citizen session has expired. Please sign in again.');
    }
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

  const tokenPayload = (await response.json()) as { access_token?: string };
  if (typeof tokenPayload?.access_token !== 'string' || !tokenPayload.access_token.trim()) {
    throw new ApiError(502, 'Invalid authentication token response.');
  }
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

export async function getAuthIdentity(authRole: ActorType): Promise<{
  actor_type: string;
  actor_id: string;
  session_id?: string | null;
  department_id?: string | null;
  auth_mode?: string;
}> {
  return apiRequest('/api/auth/me', {
    method: 'GET',
    requiresAuth: true,
    authRole,
  });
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
