import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SessionProvider, useSession } from './context/SessionContext';
import { ThemeProvider } from './context/ThemeContext';
import { UserRole } from './types';

const RootLayout = lazy(() => import('./layouts/RootLayout').then(m => ({ default: m.RootLayout })));
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard').then(m => ({ default: m.StudentDashboard })));
const PracticeCatalogue = lazy(() => import('./pages/PracticeCatalogue').then(m => ({ default: m.PracticeCatalogue })));
const PracticePlayer = lazy(() => import('./pages/PracticePlayer').then(m => ({ default: m.PracticePlayer })));
const PracticeSandboxPage = lazy(() => import('./pages/PracticeSandboxPage').then(m => ({ default: m.PracticeSandboxPage })));
const AssignedAssessments = lazy(() => import('./pages/AssignedAssessments').then(m => ({ default: m.AssignedAssessments })));
const ExamPreflightPage = lazy(() => import('./pages/ExamPreflightPage').then(m => ({ default: m.ExamPreflightPage })));
const ExamPlayerPage = lazy(() => import('./pages/ExamPlayerPage').then(m => ({ default: m.ExamPlayerPage })));
const ResultsPage = lazy(() => import('./pages/ResultsPage').then(m => ({ default: m.ResultsPage })));
const TrainerDashboard = lazy(() => import('./pages/TrainerDashboard').then(m => ({ default: m.TrainerDashboard })));
const ReviewerDashboard = lazy(() => import('./pages/ReviewerDashboard').then(m => ({ default: m.ReviewerDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const ReleaseGatePage = lazy(() => import('./pages/ReleaseGatePage').then(m => ({ default: m.ReleaseGatePage })));
const QuotaMonitorPage = lazy(() => import('./pages/QuotaMonitorPage').then(m => ({ default: m.QuotaMonitorPage })));
const AuditTrailPage = lazy(() => import('./pages/AuditTrailPage').then(m => ({ default: m.AuditTrailPage })));
const PrivacyPolicyPage = lazy(() => import('./pages/LegalPages').then(m => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = lazy(() => import('./pages/LegalPages').then(m => ({ default: m.TermsOfServicePage })));
const RefundPolicyPage = lazy(() => import('./pages/LegalPages').then(m => ({ default: m.RefundPolicyPage })));
const CookiePolicyPage = lazy(() => import('./pages/LegalPages').then(m => ({ default: m.CookiePolicyPage })));
const DataDeletionRequestPage = lazy(() => import('./pages/LegalPages').then(m => ({ default: m.DataDeletionRequestPage })));

const RouteFallback: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center p-6 bg-[#ECF1F7]">
    <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
  </div>
);

const RoleProtectedRoute: React.FC<{ allowedRoles: UserRole[]; children: React.ReactElement }> = ({
  allowedRoles,
  children,
}) => {
  const { currentUser, isAuthenticated, authLoading, logout } = useSession();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#ECF1F7]">
        <div className="clay-card px-8 py-6 text-center space-y-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-700">Verifying authenticated session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (currentUser.status === 'locked' || !currentUser.isActive) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#ECF1F7]">
        <div className="max-w-md w-full clay-card p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center font-extrabold text-xl">
            !
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Account Access Locked</h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Your account (<strong>{currentUser.email}</strong>) is currently locked by the Platform Administrator. All existing records, submissions, and results remain safely preserved.
          </p>
          {currentUser.lockedReason && (
            <div className="clay-inset p-3 text-xs text-rose-700 font-semibold">
              Reason: {currentUser.lockedReason}
            </div>
          )}
          <button
            onClick={async () => {
              await logout();
              window.location.href = '/login';
            }}
            className="clay-btn-primary px-6 py-2.5 text-xs font-bold cursor-pointer"
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  if (currentUser.mustChangePassword) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to={`/${currentUser.role}`} replace />;
  }

  return children;
};

const ApprovedStudentRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { currentUser } = useSession();
  if (currentUser?.role === 'student' && currentUser.approvalStatus !== 'approved') {
    return <Navigate to="/student" replace />;
  }
  return children;
};

export function App() {
  return (
    <ThemeProvider>
      <SessionProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
            <Route path="/login" element={<LoginPage />} />

            {/* Default landing redirects to login */}
            <Route path="/" element={<Navigate to="/login" replace />} />

            {/* Protected App Routes under RootLayout with strict Role-Based Access Control */}
            <Route element={<RootLayout />}>
              {/* Student Routes */}
              <Route path="/student" element={<RoleProtectedRoute allowedRoles={['student']}><StudentDashboard /></RoleProtectedRoute>} />
              <Route path="/student/practice" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><PracticeCatalogue /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/practice/sandbox" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><PracticeSandboxPage /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/practice/:subject" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><PracticePlayer /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/assessments" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><AssignedAssessments /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/attempts/:id/preflight" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><ExamPreflightPage /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/attempts/:id/player" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><ExamPlayerPage /></ApprovedStudentRoute></RoleProtectedRoute>} />
              <Route path="/student/results" element={<RoleProtectedRoute allowedRoles={['student']}><ApprovedStudentRoute><ResultsPage /></ApprovedStudentRoute></RoleProtectedRoute>} />

              {/* Trainer Routes */}
              <Route path="/trainer" element={<RoleProtectedRoute allowedRoles={['trainer']}><TrainerDashboard /></RoleProtectedRoute>} />
              <Route path="/trainer/questions" element={<RoleProtectedRoute allowedRoles={['trainer']}><Navigate to="/trainer?tab=create-set" replace /></RoleProtectedRoute>} />
              <Route path="/trainer/assessments/new" element={<RoleProtectedRoute allowedRoles={['trainer']}><Navigate to="/trainer?tab=create-set" replace /></RoleProtectedRoute>} />
              <Route path="/trainer/marking/:attemptId" element={<RoleProtectedRoute allowedRoles={['trainer']}><Navigate to="/trainer?tab=submissions" replace /></RoleProtectedRoute>} />

              {/* Reviewer Routes */}
              <Route path="/reviewer" element={<RoleProtectedRoute allowedRoles={['reviewer']}><ReviewerDashboard /></RoleProtectedRoute>} />
              <Route path="/reviewer/review/:attemptId" element={<RoleProtectedRoute allowedRoles={['reviewer']}><ReviewerDashboard /></RoleProtectedRoute>} />

              {/* Admin Routes */}
              <Route path="/admin" element={<RoleProtectedRoute allowedRoles={['admin']}><AdminDashboard /></RoleProtectedRoute>} />
              <Route path="/admin/users" element={<RoleProtectedRoute allowedRoles={['admin']}><Navigate to="/admin?tab=users" replace /></RoleProtectedRoute>} />
              <Route path="/admin/release" element={<RoleProtectedRoute allowedRoles={['admin']}><ReleaseGatePage /></RoleProtectedRoute>} />
              <Route path="/admin/quotas" element={<RoleProtectedRoute allowedRoles={['admin']}><QuotaMonitorPage /></RoleProtectedRoute>} />
              <Route path="/admin/audit" element={<RoleProtectedRoute allowedRoles={['admin']}><AuditTrailPage /></RoleProtectedRoute>} />

              {/* Trust, Legal & Compliance Routes */}
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/refund" element={<RefundPolicyPage />} />
              <Route path="/cookies" element={<CookiePolicyPage />} />
              <Route path="/privacy/data-request" element={<DataDeletionRequestPage />} />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Route>
          </Routes>
          </Suspense>
        </BrowserRouter>
      </SessionProvider>
    </ThemeProvider>
  );
}

export default App;
