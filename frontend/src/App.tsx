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

      {/* Staff Portals — Strictly Role-Protected (existing dashboards preserved intact) */}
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
