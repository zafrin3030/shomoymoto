import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProviders, useAuth } from './app/providers';
import { PwaProvider } from './lib/pwa';
import { AlarmProvider } from './lib/alarms';
import {
  OfflineIndicator,
  PostInstallNotificationModal,
  PwaInstallBanner,
} from './components/pwa/PwaInstallExperience';
import { NotificationPermissionPopup } from './components/pwa/NotificationPermissionPopup';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { DashboardShell } from './components/layout/TopNavLayout';
import { LandingPage } from './features/landing/LandingPage';
import {
  ForgotPasswordPage,
  LoginPage,
  ProfileSetupPage,
  RegisterPage,
  VerifyEmailPage,
} from './features/auth/AuthPages';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { TasksPage } from './features/tasks/TasksPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { DocumentsPage } from './features/documents/DocumentsPage';
import { JobSourcesView } from './features/sources/JobSourcesPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { AlarmsPage } from './features/alarms/AlarmsPage';
import { AdminAccessBlocked, AdminPage } from './features/admin/AdminPage';
import { ExpensesWorkspace } from './components/expenses/ExpensesWorkspace';

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-white">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-neutral-300 border-t-[#1E88E5] dark:border-t-[#29B6F6]" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady, emailVerified, account, profileLoading } = useAuth();

  if (!authReady || profileLoading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!emailVerified) return <Navigate to="/verify-email" replace />;
  if (!account) return <Navigate to="/setup-profile" replace />;
  return <>{children}</>;
}

function VerifiedOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, authReady, emailVerified } = useAuth();

  if (!authReady) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!emailVerified) return <Navigate to="/verify-email" replace />;
  return <>{children}</>;
}

function AdminEntryRoute() {
  const { authReady, profileLoading, isAdmin } = useAuth();

  if (!authReady || profileLoading) return <FullPageLoader />;
  if (isAdmin) return <Navigate to="/app/admin" replace />;
  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-white">
      <AdminAccessBlocked backTo="/" />
    </div>
  );
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { authReady, profileLoading, isAdmin, user } = useAuth();

  if (!authReady || profileLoading) return <FullPageLoader />;
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-[#102A43] dark:bg-[#050D1A] dark:text-white">
        <AdminAccessBlocked
          backTo={user ? '/app' : '/'}
          backLabelEn={user ? 'Back to Dashboard' : 'Go back home'}
          backLabelBn={user ? 'ড্যাশবোর্ডে ফিরুন' : 'হোম পেজে ফিরুন'}
        />
      </div>
    );
  }
  return <>{children}</>;
}

// Redirect active sessions away from landing/auth pages so landing is only for guests or after logout.
function PublicEntryRoute({ children }: { children: React.ReactNode }) {
  const { authReady, profileLoading, user, emailVerified, account } = useAuth();

  if (authReady && !profileLoading && user && emailVerified && account) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}


function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const privacy = kind === 'privacy';
  return (
    <main className="min-h-screen bg-[#F4F7FA] px-5 py-10 text-[#102A43] dark:bg-[#050D1A] dark:text-white">
      <article className="mx-auto max-w-3xl rounded-3xl bg-white p-6 shadow-sm dark:bg-[#0C1B2E] sm:p-10">
        <a href="/" className="text-sm font-semibold text-[#1E88E5]">সময়মতো</a>
        <h1 className="mt-4 text-3xl font-bold">{privacy ? 'Privacy Policy' : 'Terms of Service'}</h1>
        <p className="mt-2 text-sm opacity-70">Last updated: 27 December 2026</p>
        {privacy ? <>
          <p className="mt-6 leading-7">সময়মতো helps you manage tasks, exams, alarms, expenses, documents and job-application records. Your private records are stored under your own account and are not shown to other users or administrators.</p>
          <h2 className="mt-6 text-xl font-bold">Google Calendar and Google Drive</h2>
          <p className="mt-2 leading-7">If you connect Google Calendar, সময়মতো creates and updates reminder events that you choose. If you connect Google Drive, documents you upload are saved in your own Drive. সময়মতো only accesses files it creates or files you choose for the app, and you can disconnect access from your Google Account at any time.</p>
          <h2 className="mt-6 text-xl font-bold">Photos and AI assistant</h2>
          <p className="mt-2 leading-7">Photos you upload are stored privately for your account. Messages or notice photos you send to সহপাঠী may be processed by Google Gemini to prepare a reply or extract dates; nothing is saved to your records until you confirm it.</p>
          <h2 className="mt-6 text-xl font-bold">Your control</h2>
          <p className="mt-2 leading-7">You can edit or delete your records in the app. Disconnecting Google access stops future Calendar and Drive actions. For privacy questions, contact zafrin.free.binty@gmail.com.</p>
        </> : <>
          <p className="mt-6 leading-7">By using সময়মতো, you agree to use it lawfully and to keep your account secure. The service is provided for personal productivity, academic planning, expense tracking and job-application record keeping.</p>
          <h2 className="mt-6 text-xl font-bold">Job applications</h2>
          <p className="mt-2 leading-7">সময়মতো links to official job sources and tracks your own application records. Applications are submitted on the official websites, not inside সময়মতো. Always verify deadlines and instructions on the official source.</p>
          <h2 className="mt-6 text-xl font-bold">Reminders</h2>
          <p className="mt-2 leading-7">Reminder and alarm delivery can depend on your device, browser, notification settings and connected Google services. Please keep important deadlines in more than one place.</p>
          <h2 className="mt-6 text-xl font-bold">Contact</h2>
          <p className="mt-2 leading-7">For support, contact zafrin.free.binty@gmail.com.</p>
        </>}
      </article>
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProviders>
        <PwaProvider>
          <AlarmProvider>
            <BrowserRouter>
              <Routes>
                {/* Public routes */}
                <Route
                  path="/"
                  element={
                    <PublicEntryRoute>
                      <LandingPage />
                    </PublicEntryRoute>
                  }
                />
                <Route path="/privacy" element={<LegalPage kind="privacy" />} />
                <Route path="/terms" element={<LegalPage kind="terms" />} />
                <Route path="/circulars" element={<Navigate to="/sources" replace />} />
                <Route path="/sources" element={<JobSourcesView />} />
                <Route path="/admin" element={<AdminEntryRoute />} />

                {/* Removed demo routes redirect cleanly to login */}
                <Route path="/demo" element={<Navigate to="/login" replace />} />
                <Route path="/demo/*" element={<Navigate to="/login" replace />} />

                {/* Auth routes */}
                <Route
                  path="/login"
                  element={
                    <PublicEntryRoute>
                      <LoginPage />
                    </PublicEntryRoute>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <PublicEntryRoute>
                      <RegisterPage />
                    </PublicEntryRoute>
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <PublicEntryRoute>
                      <ForgotPasswordPage />
                    </PublicEntryRoute>
                  }
                />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route
                  path="/setup-profile"
                  element={
                    <VerifiedOnlyRoute>
                      <ProfileSetupPage />
                    </VerifiedOnlyRoute>
                  }
                />

                {/* Protected top-nav dashboard routes (real Firebase backend untouched) */}
                <Route
                  path="/app"
                  element={
                    <ProtectedRoute>
                      <DashboardShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DashboardPage />} />
                  <Route path="tasks" element={<TasksPage />} />
                  <Route path="calendar" element={<CalendarPage />} />
                  <Route path="academic" element={<CalendarPage />} />
                  <Route path="documents" element={<DocumentsPage />} />
                  <Route path="circulars" element={<Navigate to="/app/sources" replace />} />
                  <Route path="sources" element={<JobSourcesView embedded />} />
                  <Route path="career" element={<JobSourcesView embedded />} />
                  <Route path="reports" element={<TasksPage />} />
                  <Route path="expenses" element={<ExpensesWorkspace />} />
                  <Route path="alarms" element={<AlarmsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                {/* Dedicated owner-only Admin panel route (real Firebase role guard) */}
                <Route
                  path="/app/admin"
                  element={
                    <AdminRoute>
                      <AdminPage />
                    </AdminRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            <OfflineIndicator />
            <PwaInstallBanner />
            <PostInstallNotificationModal />
            <NotificationPermissionPopup />
          </AlarmProvider>
        </PwaProvider>
      </AppProviders>
    </ErrorBoundary>
  );
}
