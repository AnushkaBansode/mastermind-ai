import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  CITIZEN_AUTH_CHANGED_EVENT,
  clearAllAuthSessions,
  ensureCitizenAuthToken,
  getActiveStoredAuth,
  getAuthenticatedActor,
  getBackendAuthMode,
  getCachedCitizenAuth,
  loginStaffAccount,
  STAFF_AUTH_CHANGED_EVENT,
} from '../services/apiClient';
import type { ActorType, BackendAuthMode, StaffRole } from '../types/grievance';

export type UserRole = Exclude<ActorType, 'AI_SYSTEM'>;

export interface AuthenticatedUser {
  role: UserRole;
  actorId: string;
  sessionId: string | null;
  departmentId: string | null;
  verifiedWithBackend: boolean;
}

export function getAuthorizedDashboardPath(role: UserRole): string {
  switch (role) {
    case 'CITIZEN':
      return '/citizen';
    case 'OFFICER':
      return '/officer';
    case 'HUMAN_REVIEWER':
      return '/reviewer';
    case 'SUPERVISOR':
      return '/supervisor';
  }
}

interface AuthContextValue {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  authMode: BackendAuthMode;
  startCitizenSession: () => Promise<AuthenticatedUser>;
  loginStaff: (params: {
    role: StaffRole;
    username: string;
    password: string;
    departmentId?: string | null;
  }) => Promise<AuthenticatedUser>;
  logout: () => void;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readLocalUser(): AuthenticatedUser | null {
  const stored = getActiveStoredAuth();
  if (!stored) return null;
  return {
    role: stored.role,
    actorId: stored.actorId,
    sessionId: stored.sessionId ?? null,
    departmentId: stored.departmentId ?? null,
    verifiedWithBackend: false,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(() => readLocalUser());
  const [isInitializing, setIsInitializing] = useState<boolean>(() => readLocalUser() !== null);
  const [authMode, setAuthMode] = useState<BackendAuthMode>('unknown');

  const verifyCurrentUser = useCallback(async () => {
    const stored = getActiveStoredAuth();
    if (!stored) {
      setUser(null);
      setIsInitializing(false);
      return;
    }

    const identity = await getAuthenticatedActor(stored.role);
    if (identity && identity.actor_type !== 'AI_SYSTEM') {
      setUser({
        role: identity.actor_type,
        actorId: identity.actor_id,
        sessionId: identity.session_id ?? stored.sessionId ?? null,
        departmentId: identity.department_id ?? stored.departmentId ?? null,
        verifiedWithBackend: true,
      });
    } else if (!getActiveStoredAuth()) {
      // Cleared due to 401 expiry/invalid signature
      setUser(null);
    } else {
      // Backend unreachable; keep cached token info flagged as unverified
      setUser({
        role: stored.role,
        actorId: stored.actorId,
        sessionId: stored.sessionId ?? null,
        departmentId: stored.departmentId ?? null,
        verifiedWithBackend: false,
      });
    }
    setIsInitializing(false);
  }, []);

  useEffect(() => {
    let active = true;
    void getBackendAuthMode().then((mode) => {
      if (active) setAuthMode(mode);
    });
    void verifyCurrentUser();

    const syncFromEvent = () => {
      setUser(readLocalUser());
    };
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, syncFromEvent);
    window.addEventListener(CITIZEN_AUTH_CHANGED_EVENT, syncFromEvent);
    return () => {
      active = false;
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, syncFromEvent);
      window.removeEventListener(CITIZEN_AUTH_CHANGED_EVENT, syncFromEvent);
    };
  }, [verifyCurrentUser]);

  const startCitizenSession = useCallback(async (): Promise<AuthenticatedUser> => {
    // Enforce single active role per browser session so roles never leak/mix
    clearAllAuthSessions();
    await ensureCitizenAuthToken(true);
    const cached = getCachedCitizenAuth();
    if (!cached) {
      throw new Error('Citizen session could not be initialized.');
    }
    const created: AuthenticatedUser = {
      role: 'CITIZEN',
      actorId: cached.actorId,
      sessionId: cached.sessionId,
      departmentId: null,
      verifiedWithBackend: true,
    };
    setUser(created);
    return created;
  }, []);

  const loginStaff = useCallback(
    async (params: {
      role: StaffRole;
      username: string;
      password: string;
      departmentId?: string | null;
    }): Promise<AuthenticatedUser> => {
      // Enforce single active role per browser session
      clearAllAuthSessions();
      const session = await loginStaffAccount(params);
      const authenticated: AuthenticatedUser = {
        role: session.role,
        actorId: session.actorId,
        sessionId: null,
        departmentId: session.departmentId ?? null,
        verifiedWithBackend: true,
      };
      setUser(authenticated);
      return authenticated;
    },
    []
  );

  const logout = useCallback(() => {
    clearAllAuthSessions();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isInitializing,
        authMode,
        startCitizenSession,
        loginStaff,
        logout,
        refreshAuth: verifyCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
