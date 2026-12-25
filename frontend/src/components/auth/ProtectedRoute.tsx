import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import {
  canRoleAccessPortal,
  getExplicitStaffSession,
  hasActiveCitizenSession,
  STAFF_AUTH_CHANGED_EVENT,
} from '../../services/apiClient';
import type { PortalId, StaffRole } from '../../types/grievance';

const DEFAULT_LOGIN_ROLE: Record<PortalId, StaffRole> = {
  citizen: 'OFFICER',
  officer: 'OFFICER',
  department: 'OFFICER',
  'human-review': 'HUMAN_REVIEWER',
  admin: 'SUPERVISOR',
};

export function ProtectedRoute({
  portal,
  children,
}: {
  portal: PortalId;
  children: ReactNode;
}) {
  const location = useLocation();
  const [sessionTick, setSessionTick] = useState(0);

  useEffect(() => {
    const onAuthChanged = () => setSessionTick((n) => n + 1);
    window.addEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    return () => {
      window.removeEventListener(STAFF_AUTH_CHANGED_EVENT, onAuthChanged);
    };
  }, []);

  const staffSession = sessionTick >= 0 ? getExplicitStaffSession() : null;
  const citizenAuthed = sessionTick >= 0 ? hasActiveCitizenSession() : false;

  // Scenario 2: Unauthenticated visitors cannot enter protected portals; redirect cleanly to login landing page
  if (!staffSession && !citizenAuthed) {
    return (
      <Navigate
        to="/"
        replace
        state={{
          from: location.pathname,
          portal,
        }}
      />
    );
  }

  // Scenario 4 & RBAC: Authenticated users attempting an unauthorized portal see 403 Unauthorized
  const allowed = canRoleAccessPortal(staffSession, portal, citizenAuthed);
  if (!allowed) {
    return (
      <Navigate
        to="/unauthorized"
        replace
        state={{
          from: location.pathname,
          portal,
          requiredRole: DEFAULT_LOGIN_ROLE[portal],
        }}
      />
    );
  }

  return <>{children}</>;
}
