import { useMemo } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { DevPreviewProvider } from './DevPreviewContext';
import { createDevPreviewAdapter } from './devPreviewFixtures';
import { OfficerOverviewPage } from '../pages/officer/OfficerOverviewPage';
import { OfficerGrievancesPage } from '../pages/officer/OfficerGrievancesPage';
import { OfficerCaseWorkspacePage } from '../pages/officer/OfficerCaseWorkspacePage';
import { OfficerPriorityPage } from '../pages/officer/OfficerPriorityPage';
import { OfficerHistoryPage } from '../pages/officer/OfficerHistoryPage';
import { OfficerNotificationsPage } from '../pages/officer/OfficerNotificationsPage';
import { OfficerProfilePage } from '../pages/officer/OfficerProfilePage';
import { DepartmentOverviewPage } from '../pages/department/DepartmentOverviewPage';
import { DepartmentGrievancesPage } from '../pages/department/DepartmentGrievancesPage';
import { DepartmentCaseDetailPage } from '../pages/department/DepartmentCaseDetailPage';
import { DepartmentWorkloadPage } from '../pages/department/DepartmentWorkloadPage';
import { DepartmentAnalyticsPage } from '../pages/department/DepartmentAnalyticsPage';
import { DepartmentLocalityPage } from '../pages/department/DepartmentLocalityPage';
import { DepartmentEscalationsPage } from '../pages/department/DepartmentEscalationsPage';
import { DepartmentAuditPage } from '../pages/department/DepartmentAuditPage';
import { DepartmentProfilePage } from '../pages/department/DepartmentProfilePage';
import { HumanReviewOverviewPage } from '../pages/humanReview/HumanReviewOverviewPage';
import { HumanReviewSensitiveCasesPage } from '../pages/humanReview/HumanReviewSensitiveCasesPage';
import { HumanReviewCaseWorkspacePage } from '../pages/humanReview/HumanReviewCaseWorkspacePage';
import { HumanReviewHistoryPage } from '../pages/humanReview/HumanReviewHistoryPage';
import { HumanReviewNotificationsPage } from '../pages/humanReview/HumanReviewNotificationsPage';
import { HumanReviewHelpPage } from '../pages/humanReview/HumanReviewHelpPage';
import { AdminOverviewPage } from '../pages/admin/AdminOverviewPage';
import { AdminIncidentsPage } from '../pages/admin/AdminIncidentsPage';
import { AdminIncidentDetailPage } from '../pages/admin/AdminIncidentDetailPage';
import { AdminDepartmentsPage } from '../pages/admin/AdminDepartmentsPage';
import { AdminGeographicPage } from '../pages/admin/AdminGeographicPage';
import { AdminEscalationsPage } from '../pages/admin/AdminEscalationsPage';
import { AdminInsightsPage } from '../pages/admin/AdminInsightsPage';
import { AdminAuditLogsPage } from '../pages/admin/AdminAuditLogsPage';

/**
 * Development-only preview routers for visual inspection prior to final RBAC.
 * Mounted ONLY when `import.meta.env.DEV === true`.
 * Uses isolated synthetic demo fixtures (`DEMO-NND-*`) and never touches
 * production authentication, backend authorization, or real citizen records.
 */
export function OfficerDevPreviewRouter() {
  const adapter = useMemo(() => createDevPreviewAdapter('OFFICER'), []);
  return (
    <DevPreviewProvider adapter={adapter}>
      <Routes>
        <Route path="dashboard" element={<OfficerOverviewPage />} />
        <Route path="grievances" element={<OfficerGrievancesPage />} />
        <Route path="grievances/:referenceId" element={<OfficerCaseWorkspacePage />} />
        <Route path="priority" element={<OfficerPriorityPage />} />
        <Route path="history" element={<OfficerHistoryPage />} />
        <Route path="notifications" element={<OfficerNotificationsPage />} />
        <Route path="profile" element={<OfficerProfilePage />} />
        <Route path="*" element={<Navigate to="/preview/officer/dashboard" replace />} />
      </Routes>
    </DevPreviewProvider>
  );
}

export function DepartmentDevPreviewRouter() {
  const adapter = useMemo(() => createDevPreviewAdapter('SUPERVISOR'), []);
  return (
    <DevPreviewProvider adapter={adapter}>
      <Routes>
        <Route path="dashboard" element={<DepartmentOverviewPage />} />
        <Route path="grievances" element={<DepartmentGrievancesPage />} />
        <Route path="grievances/:referenceId" element={<DepartmentCaseDetailPage />} />
        <Route path="workload" element={<DepartmentWorkloadPage />} />
        <Route path="analytics" element={<DepartmentAnalyticsPage />} />
        <Route path="locality" element={<DepartmentLocalityPage />} />
        <Route path="escalations" element={<DepartmentEscalationsPage />} />
        <Route path="audit" element={<DepartmentAuditPage />} />
        <Route path="profile" element={<DepartmentProfilePage />} />
        <Route path="*" element={<Navigate to="/preview/department/dashboard" replace />} />
      </Routes>
    </DevPreviewProvider>
  );
}

export function HumanReviewDevPreviewRouter() {
  const adapter = useMemo(() => createDevPreviewAdapter('HUMAN_REVIEWER'), []);
  return (
    <DevPreviewProvider adapter={adapter}>
      <Routes>
        <Route path="dashboard" element={<HumanReviewOverviewPage />} />
        <Route path="sensitive-cases" element={<HumanReviewSensitiveCasesPage />} />
        <Route path="cases/:reviewId" element={<HumanReviewCaseWorkspacePage />} />
        <Route path="history" element={<HumanReviewHistoryPage />} />
        <Route path="notifications" element={<HumanReviewNotificationsPage />} />
        <Route path="help" element={<HumanReviewHelpPage />} />
        <Route path="*" element={<Navigate to="/preview/human-review/dashboard" replace />} />
      </Routes>
    </DevPreviewProvider>
  );
}

export function AdminDevPreviewRouter() {
  const adapter = useMemo(() => createDevPreviewAdapter('ADMIN'), []);
  return (
    <DevPreviewProvider adapter={adapter}>
      <Routes>
        <Route path="dashboard" element={<AdminOverviewPage />} />
        <Route path="incidents" element={<AdminIncidentsPage />} />
        <Route path="incidents/:incidentId" element={<AdminIncidentDetailPage />} />
        <Route path="departments" element={<AdminDepartmentsPage />} />
        <Route path="analytics" element={<AdminDepartmentsPage />} />
        <Route path="geographic" element={<AdminGeographicPage />} />
        <Route path="escalations" element={<AdminEscalationsPage />} />
        <Route path="insights" element={<AdminInsightsPage />} />
        <Route path="audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="*" element={<Navigate to="/preview/admin/dashboard" replace />} />
      </Routes>
    </DevPreviewProvider>
  );
}
