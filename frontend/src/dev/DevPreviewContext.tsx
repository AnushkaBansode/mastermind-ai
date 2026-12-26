import { createContext, useContext, type ReactNode } from 'react';
import type {
  AuditEvent,
  DepartmentRecord,
  GrievanceCase,
  GrievanceStatus,
  HistoricalGrievanceRecord,
  HumanReviewTask,
  IncidentDetail,
  NotificationRecord,
  SlaSweepSummary,
  SupervisorDashboardData,
} from '../types/grievance';

export type PreviewRoleKey = 'OFFICER' | 'SUPERVISOR' | 'HUMAN_REVIEWER' | 'ADMIN';

export interface DevPreviewAdapter {
  enabled: true;
  role: PreviewRoleKey;
  actorId: string;
  departmentId: string;
  departmentName: string;
  /** Route prefix for internal links inside the previewed dashboard */
  basePath: '/preview';
  listGrievances: () => Promise<GrievanceCase[]>;
  getGrievance: (refOrId: string) => Promise<GrievanceCase | null>;
  listDepartments: () => Promise<DepartmentRecord[]>;
  updateGrievanceStatus: (
    grievanceId: string,
    newStatus: GrievanceStatus,
    departmentId?: string,
    reason?: string
  ) => Promise<GrievanceCase>;
  assignGrievance: (
    idOrRef: string,
    departmentId: string,
    reason: string,
    assigneeId?: string
  ) => Promise<GrievanceCase>;
  listHumanReviews: () => Promise<HumanReviewTask[]>;
  submitReviewDecision: (
    reviewId: string,
    decision: 'APPROVED' | 'REASSIGNED' | 'INFO_REQUESTED',
    notes: string
  ) => Promise<HumanReviewTask>;
  getIncident: (incidentId: string) => Promise<IncidentDetail | null>;
  linkIncident: (payload: {
    primary_id_or_ref: string;
    duplicate_id_or_ref: string;
    similarity_score: number;
    explanation: string;
  }) => Promise<IncidentDetail>;
  listHistoricalGrievances: () => Promise<HistoricalGrievanceRecord[]>;
  listNotifications: () => Promise<NotificationRecord[]>;
  getSupervisorDashboard: () => Promise<SupervisorDashboardData>;
  acknowledgeEscalation: (escalationId: string) => Promise<void>;
  triggerSlaSweep: () => Promise<SlaSweepSummary>;
  listAuditLogs: (entityId?: string) => Promise<AuditEvent[]>;
}

export interface DevPreviewState {
  enabled: boolean;
  basePath: string;
  adapter: DevPreviewAdapter | null;
}

const DISABLED_PREVIEW: DevPreviewState = {
  enabled: false,
  basePath: '',
  adapter: null,
};

const DevPreviewContext = createContext<DevPreviewState>(DISABLED_PREVIEW);

export function DevPreviewProvider({
  adapter,
  children,
}: {
  adapter: DevPreviewAdapter;
  children: ReactNode;
}) {
  return (
    <DevPreviewContext.Provider
      value={{
        enabled: true,
        basePath: adapter.basePath,
        adapter,
      }}
    >
      {children}
    </DevPreviewContext.Provider>
  );
}

/**
 * Returns the active development-only preview adapter when mounted inside
 * a `/preview/*` route (guarded by `import.meta.env.DEV`).
 * Always returns `{ enabled: false, basePath: '', adapter: null }` in production routes.
 */
export function useDevPreview(): DevPreviewState {
  return useContext(DevPreviewContext);
}
