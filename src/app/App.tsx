import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth';
import { AppLayout, RequireAuth } from './components/Shell';
import { WorkspaceProvider } from './workspace';
import { LandingPage } from './pages/Landing';
import { LoginPage, SignupPage, VerifyEmailPage } from './pages/Auth';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordReset';
import { ProjectsPage } from './pages/Projects';
import { ProjectPage } from './pages/Project';
import { LibraryPage } from './pages/Library';
import { FilesPage } from './pages/Files';
import { KnowledgePage } from './pages/Knowledge';
import { SettingsPage } from './pages/Settings';
import { OnboardingPage } from './pages/Onboarding';
import { StudyPage } from './pages/Study';
import { AdminProvidersPage } from './pages/AdminProviders';
import { AdminBillingPage } from './pages/AdminBilling';
import { AdminConsolePage } from './pages/AdminConsole';
import { AtlasPage } from '../atlas/AtlasPage';
import { ScienceLabPage } from '../science/ScienceLabPage';
import { BoardPage, GuestBoardPage } from './pages/BoardPage';
import { StudioPage } from './pages/StudioPage';
import { NotFoundPage } from './pages/NotFound';
import { PricingPage } from './pages/Pricing';
import { GuardianConsentPage, PrivacyPage, TermsPage } from './pages/Legal';

function LegacyRedirect() {
  useEffect(() => {
    window.location.replace('/legacy.html');
  }, []);
  return (
    <div className="grid min-h-dvh place-items-center text-sm text-slate-600">
      جارٍ فتح النسخة التجريبية…
    </div>
  );
}

export default function App() {
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const register = () => {
      void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
        console.warn('service_worker_registration_failed', error instanceof Error ? error.message : 'unknown');
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);

  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/modern.html" element={<Navigate to="/" replace />} />
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/board" element={<GuestBoardPage />} />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/admin" element={<Navigate to="/app/admin" replace />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/legacy" element={<LegacyRedirect />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/guardian-consent" element={<GuardianConsentPage />} />
        <Route
          path="/app"
          element={
            <RequireAuth>
              <WorkspaceProvider>
                <AppLayout />
              </WorkspaceProvider>
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="projects" replace />} />
          <Route path="studio" element={<StudioPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectPage />} />
          <Route path="boards/:boardId" element={<BoardPage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="files" element={<FilesPage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="onboarding" element={<OnboardingPage />} />
          <Route path="study" element={<StudyPage />} />
          <Route path="admin" element={<AdminConsolePage />} />
          <Route path="admin/providers" element={<AdminProvidersPage />} />
          <Route path="admin/billing" element={<AdminBillingPage />} />
          <Route path="atlas" element={<AtlasPage />} />
          <Route path="science" element={<ScienceLabPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthProvider>
  );
}
