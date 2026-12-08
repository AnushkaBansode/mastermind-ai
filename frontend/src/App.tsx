import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppShell } from './components/layout/AppShell';
import { CitizenIntakePage } from './pages/CitizenIntakePage';
import { CitizenTrackingPage } from './pages/CitizenTrackingPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';
import { SupervisorDashboardPage } from './pages/SupervisorDashboardPage';
import { ReviewerQueuePage } from './pages/ReviewerQueuePage';

export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<CitizenIntakePage />} />
        <Route path="/track" element={<CitizenTrackingPage />} />
        <Route path="/track/:referenceId" element={<CitizenTrackingPage />} />
        <Route path="/officer" element={<OfficerDashboardPage />} />
        <Route path="/supervisor" element={<SupervisorDashboardPage />} />
        <Route path="/reviewer" element={<ReviewerQueuePage />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </LanguageProvider>
    </ThemeProvider>
  );
}
