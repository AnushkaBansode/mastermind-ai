import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { PublicLandingPage } from './pages/PublicLandingPage';
import { LoginPage } from './pages/LoginPage';
import { PublicInfoPage } from './pages/PublicInfoPage';
import { NandedCitizenHomePage } from './pages/citizen/NandedCitizenHomePage';
import { NandedSubmitComplaintPage } from './pages/citizen/NandedSubmitComplaintPage';
import { NandedMyComplaintsPage } from './pages/citizen/NandedMyComplaintsPage';
import { NandedTrackComplaintPage } from './pages/citizen/NandedTrackComplaintPage';
import { NandedNotificationsPage } from './pages/citizen/NandedNotificationsPage';
import { NandedFeedbackAppealsPage } from './pages/citizen/NandedFeedbackAppealsPage';
import { NandedHelpSupportPage } from './pages/citizen/NandedHelpSupportPage';
import { CitizenIntakePage } from './pages/CitizenIntakePage';
import { CitizenTrackingPage } from './pages/CitizenTrackingPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';
import { SupervisorDashboardPage } from './pages/SupervisorDashboardPage';
import { ReviewerQueuePage } from './pages/ReviewerQueuePage';
import { OfficerOverviewPage } from './pages/officer/OfficerOverviewPage';
import { OfficerGrievancesPage } from './pages/officer/OfficerGrievancesPage';
import { OfficerPriorityPage } from './pages/officer/OfficerPriorityPage';
import { OfficerCaseWorkspacePage } from './pages/officer/OfficerCaseWorkspacePage';
import { OfficerHistoryPage } from './pages/officer/OfficerHistoryPage';
import { OfficerNotificationsPage } from './pages/officer/OfficerNotificationsPage';
import { OfficerProfilePage } from './pages/officer/OfficerProfilePage';
import { DepartmentOverviewPage } from './pages/department/DepartmentOverviewPage';
import { DepartmentGrievancesPage } from './pages/department/DepartmentGrievancesPage';
import { DepartmentCaseDetailPage } from './pages/department/DepartmentCaseDetailPage';
import { DepartmentWorkloadPage } from './pages/department/DepartmentWorkloadPage';
import { DepartmentAnalyticsPage } from './pages/department/DepartmentAnalyticsPage';
import { DepartmentLocalityPage } from './pages/department/DepartmentLocalityPage';
import { DepartmentEscalationsPage } from './pages/department/DepartmentEscalationsPage';
import { DepartmentAuditPage } from './pages/department/DepartmentAuditPage';
import { DepartmentProfilePage } from './pages/department/DepartmentProfilePage';
import { HumanReviewOverviewPage } from './pages/humanReview/HumanReviewOverviewPage';
import { HumanReviewSensitiveCasesPage } from './pages/humanReview/HumanReviewSensitiveCasesPage';
import { HumanReviewCaseWorkspacePage } from './pages/humanReview/HumanReviewCaseWorkspacePage';
import { HumanReviewHistoryPage } from './pages/humanReview/HumanReviewHistoryPage';
import { HumanReviewNotificationsPage } from './pages/humanReview/HumanReviewNotificationsPage';
import { HumanReviewHelpPage } from './pages/humanReview/HumanReviewHelpPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminIncidentsPage } from './pages/admin/AdminIncidentsPage';
import { AdminIncidentDetailPage } from './pages/admin/AdminIncidentDetailPage';
import { AdminDepartmentsPage } from './pages/admin/AdminDepartmentsPage';
import { AdminGeographicPage } from './pages/admin/AdminGeographicPage';
import { AdminEscalationsPage } from './pages/admin/AdminEscalationsPage';
import { AdminInsightsPage } from './pages/admin/AdminInsightsPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';

// Strictly development-only lazy preview routers (excluded from production builds)
const OfficerDevPreviewRouter = import.meta.env.DEV
  ? lazy(() =>
      import('./dev/DevPreviewRoutes').then((m) => ({ default: m.OfficerDevPreviewRouter }))
    )
  : null;
const DepartmentDevPreviewRouter = import.meta.env.DEV
  ? lazy(() =>
      import('./dev/DevPreviewRoutes').then((m) => ({ default: m.DepartmentDevPreviewRouter }))
    )
  : null;
const HumanReviewDevPreviewRouter = import.meta.env.DEV
  ? lazy(() =>
      import('./dev/DevPreviewRoutes').then((m) => ({ default: m.HumanReviewDevPreviewRouter }))
    )
  : null;
const AdminDevPreviewRouter = import.meta.env.DEV
  ? lazy(() =>
      import('./dev/DevPreviewRoutes').then((m) => ({ default: m.AdminDevPreviewRouter }))
    )
  : null;

function WithAppShell({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Common Public Website (accessible without authentication) */}
      <Route path="/" element={<PublicLandingPage />} />
      <Route path="/about" element={<PublicInfoPage page="about" />} />
      <Route path="/privacy" element={<PublicInfoPage page="privacy" />} />
      <Route path="/terms" element={<PublicInfoPage page="terms" />} />
      <Route path="/accessibility" element={<PublicInfoPage page="accessibility" />} />
      <Route path="/help" element={<PublicInfoPage page="help" />} />
      <Route path="/sitemap" element={<PublicInfoPage page="sitemap" />} />
      <Route path="/login" element={<LoginPage />} />

      {/* Complete Nanded Citizen Portal — Strictly CITIZEN role only */}
      <Route
        path="/citizen"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedCitizenHomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/submit"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedSubmitComplaintPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/chat"
        element={<Navigate to="/citizen/submit" replace />}
      />
      <Route
        path="/citizen/complaints"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedMyComplaintsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/complaints/:referenceId"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedTrackComplaintPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/track"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedTrackComplaintPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/track/:referenceId"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedTrackComplaintPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/notifications"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedNotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/feedback"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedFeedbackAppealsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/citizen/help"
        element={
          <ProtectedRoute allowedRoles={['CITIZEN']}>
            <NandedHelpSupportPage />
          </ProtectedRoute>
        }
      />

      {/* Preserved Legacy Citizen Routes (keep existing tests & deep links working) */}
      <Route
        path="/submit"
        element={
          <WithAppShell>
            <CitizenIntakePage />
          </WithAppShell>
        }
      />
      <Route path="/intake" element={<Navigate to="/citizen/chat" replace />} />
      <Route
        path="/track"
        element={
          <WithAppShell>
            <CitizenTrackingPage />
          </WithAppShell>
        }
      />
      <Route
        path="/track/:referenceId"
        element={
          <WithAppShell>
            <CitizenTrackingPage />
          </WithAppShell>
        }
      />

      {/* Development-Only Visual Preview Routes (never mounted in production builds) */}
      {import.meta.env.DEV &&
      OfficerDevPreviewRouter &&
      DepartmentDevPreviewRouter &&
      HumanReviewDevPreviewRouter &&
      AdminDevPreviewRouter ? (
        <>
          <Route
            path="/preview/officer/*"
            element={
              <Suspense fallback={null}>
                <OfficerDevPreviewRouter />
              </Suspense>
            }
          />
          <Route
            path="/preview/department/*"
            element={
              <Suspense fallback={null}>
                <DepartmentDevPreviewRouter />
              </Suspense>
            }
          />
          <Route
            path="/preview/human-review/*"
            element={
              <Suspense fallback={null}>
                <HumanReviewDevPreviewRouter />
              </Suspense>
            }
          />
          <Route
            path="/preview/admin/*"
            element={
              <Suspense fallback={null}>
                <AdminDevPreviewRouter />
              </Suspense>
            }
          />
        </>
      ) : null}

      {/* Independent Interface 4: Human Review Dashboard (HUMAN_REVIEWER only) */}
      <Route
        path="/human-review/dashboard"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewOverviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/human-review/sensitive-cases"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewSensitiveCasesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/human-review/cases/:reviewId"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewCaseWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/human-review/history"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewHistoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/human-review/notifications"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewNotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/human-review/help"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <HumanReviewHelpPage />
          </ProtectedRoute>
        }
      />

      {/* Independent Interface 5: Administrator / Collector Dashboard (SUPERVISOR role) */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminOverviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/incidents"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminIncidentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/incidents/:incidentId"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminIncidentDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/departments"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminDepartmentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminDepartmentsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/geographic"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminGeographicPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/escalations"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminEscalationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/insights"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminInsightsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/audit-logs"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <AdminAuditLogsPage />
          </ProtectedRoute>
        }
      />

      {/* Independent Interface 2: Officer Dashboard */}
      <Route
        path="/officer/dashboard"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerOverviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/grievances"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerGrievancesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/grievances/:referenceId"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerCaseWorkspacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/priority"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerPriorityPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/history"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerHistoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/notifications"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerNotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/officer/profile"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <OfficerProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Independent Interface 3: Department Dashboard */}
      <Route
        path="/department/dashboard"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentOverviewPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/grievances"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentGrievancesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/grievances/:referenceId"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentCaseDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/workload"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentWorkloadPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/analytics"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentAnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/locality"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentLocalityPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/escalations"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentEscalationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/audit"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentAuditPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/department/profile"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <DepartmentProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Preserved Staff Portals — Strictly Role-Protected (existing dashboards preserved intact) */}
      <Route
        path="/officer"
        element={
          <ProtectedRoute allowedRoles={['OFFICER']}>
            <WithAppShell>
              <OfficerDashboardPage />
            </WithAppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/reviewer"
        element={
          <ProtectedRoute allowedRoles={['HUMAN_REVIEWER']}>
            <WithAppShell>
              <ReviewerQueuePage />
            </WithAppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/supervisor"
        element={
          <ProtectedRoute allowedRoles={['SUPERVISOR']}>
            <WithAppShell>
              <SupervisorDashboardPage />
            </WithAppShell>
          </ProtectedRoute>
        }
      />

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AccessibilityProvider>
        <LanguageProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </LanguageProvider>
      </AccessibilityProvider>
    </ThemeProvider>
  );
}
