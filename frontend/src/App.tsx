import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { PublicLandingPage } from './pages/PublicLandingPage';
import { LoginPage } from './pages/LoginPage';
import { CitizenPortalPage } from './pages/CitizenPortalPage';
import { PublicInfoPage } from './pages/PublicInfoPage';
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
      {/* Public Landing & Informational Routes */}
      <Route path="/" element={<PublicLandingPage />} />
      <Route path="/about" element={<PublicInfoPage page="about" />} />
      <Route path="/privacy" element={<PublicInfoPage page="privacy" />} />
      <Route path="/terms" element={<PublicInfoPage page="terms" />} />
      <Route path="/accessibility" element={<PublicInfoPage page="accessibility" />} />
      <Route path="/help" element={<PublicInfoPage page="help" />} />
      <Route path="/sitemap" element={<PublicInfoPage page="sitemap" />} />

      {/* Supported Auth & Citizen Portal Entry Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/citizen" element={<CitizenPortalPage />} />

      {/* Existing Functional Citizen Flows (preserved inside AppShell) */}
      <Route
        path="/submit"
        element={
          <WithAppShell>
            <CitizenIntakePage />
          </WithAppShell>
        }
      />
      <Route
        path="/intake"
        element={<Navigate to="/submit" replace />}
      />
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

      {/* Existing Staff Portal Routes (preserved intact for future portal rebuilds) */}
      <Route
        path="/officer"
        element={
          <WithAppShell>
            <OfficerDashboardPage />
          </WithAppShell>
        }
      />
      <Route
        path="/supervisor"
        element={
          <WithAppShell>
            <SupervisorDashboardPage />
          </WithAppShell>
        }
      />
      <Route
        path="/reviewer"
        element={
          <WithAppShell>
            <ReviewerQueuePage />
          </WithAppShell>
        }
      />

      {/* Fallback to Public Landing Page */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AccessibilityProvider>
        <LanguageProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </LanguageProvider>
      </AccessibilityProvider>
    </ThemeProvider>
  );
}
