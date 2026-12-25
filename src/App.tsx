import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { MigrationService, supabase } from './services/supabaseService';

// Layouts (loaded eagerly — always needed)
import AuthLayout from './layouts/AuthLayout';
import DashboardLayout from './layouts/DashboardLayout';

// Pages loaded on demand (code-splitting: each page downloads only when visited)
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));

const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const ProjectsPage = lazy(() => import('./pages/projects/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('./pages/projects/ProjectDetailPage'));
const CreateProjectPage = lazy(() => import('./pages/projects/CreateProjectPage'));
const EditProjectPage = lazy(() => import('./pages/projects/EditProjectPage'));
const EligibilityPage = lazy(() => import('./pages/eligibility/EligibilityPage'));
const EvaluationPage = lazy(() => import('./pages/evaluation/EvaluationPage'));
const EvaluationPreparationPage = lazy(() => import('./pages/evaluation/EvaluationPreparationPage'));
const EvaluationReportsPage = lazy(() => import('./pages/evaluation/EvaluationReportsPage'));
const FormalizationPage = lazy(() => import('./pages/formalization/FormalizationPage'));
const MonitoringPage = lazy(() => import('./pages/monitoring/MonitoringPage'));
const StatisticsPage = lazy(() => import('./pages/statistics/StatisticsPage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));
const FormBuilderPage = lazy(() => import('./pages/manager/FormBuilderPage'));
const FormTemplatesPage = lazy(() => import('./pages/manager/FormTemplatesPage'));

const UserManagementPage = lazy(() => import('./pages/admin/UserManagementPage'));
const ParametersPage = lazy(() => import('./pages/admin/ParametersPage'));
const ProgramManagementPage = lazy(() => import('./pages/admin/ProgramManagementPage'));
const PartnerManagementPage = lazy(() => import('./pages/admin/PartnerManagementPage'));
const StatusHistoryPage = lazy(() => import('./pages/admin/StatusHistoryPage'));
const LoginHistoryPage = lazy(() => import('./pages/admin/LoginHistoryPage'));
const UserManualPage = lazy(() => import('./pages/admin/UserManualPage'));
const ActivitySectorsPage = lazy(() => import('./pages/admin/ActivitySectorsPage'));

const PublicSubmissionPage = lazy(() => import('./pages/public/PublicSubmissionPage'));

// Full-page loader shown while a lazily loaded page downloads
const PageFallback = () => (
  <div className="min-h-screen bg-gray-50 flex items-center justify-center">
    <div className="text-center">
      <div className="h-10 w-10 mx-auto border-[3px] border-primary-600 border-t-transparent rounded-full animate-spin" />
      <p className="mt-4 text-sm text-gray-500">Chargement…</p>
    </div>
  </div>
);

// Protected Route Component
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

// Auth Session Listener Component
const AuthSessionListener = ({ children }: { children: React.ReactNode }) => {
  const { logout, isAuthenticated } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!supabase) return;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const isPublicSubmissionPage = location.pathname.startsWith('/submit/');

      if (isPublicSubmissionPage) {
        return;
      }

      if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' && !session) {
        if (isAuthenticated) {
          logout();
          navigate('/login', { replace: true });
        }
      }

      if (event === 'TOKEN_REFRESHED' && !session) {
        logout();
        navigate('/login', { replace: true });
      }
    });

    const checkSession = async () => {
      const isPublicSubmissionPage = location.pathname.startsWith('/submit/');
      if (isPublicSubmissionPage) return;

      const { data: { session }, error } = await supabase.auth.getSession();

      if (error || !session) {
        if (isAuthenticated && !location.pathname.startsWith('/login') && !location.pathname.startsWith('/register')) {
          logout();
          navigate('/login', { replace: true });
        }
      }
    };

    if (isAuthenticated) {
      checkSession();
    }

    return () => {
      subscription.unsubscribe();
    };
  }, [logout, isAuthenticated, location.pathname, navigate]);

  return <>{children}</>;
};

function App() {
  React.useEffect(() => {
    const initializeSupabase = async () => {
      try {
        const hasSupabaseConfig = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY;

        if (hasSupabaseConfig) {
          const hasSeeded = localStorage.getItem('app_data_seeded');
          if (!hasSeeded && import.meta.env.MODE === 'development') {
            await MigrationService.seedData();
            localStorage.setItem('app_data_seeded', 'true');
          }
        }
      } catch (error) {
        console.error('Supabase initialization error:', error);
      }
    };

    initializeSupabase();
  }, []);
  
  return (
    <Router>
      <AuthSessionListener>
        <Suspense fallback={<PageFallback />}>
        <Routes>
          {/* Public Routes */}
          <Route path="/submit/:programId" element={<PublicSubmissionPage />} />

          {/* Auth Routes */}
          <Route path="/" element={<AuthLayout />}>
            <Route index element={<Navigate to="/login" replace />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
          </Route>

          {/* Dashboard Routes */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }>
            <Route index element={<DashboardPage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="projects/create" element={<CreateProjectPage />} />
            <Route path="projects/:id" element={<ProjectDetailPage />} />
            <Route path="projects/:id/edit" element={<EditProjectPage />} />
            <Route path="eligibility" element={<EligibilityPage />} />
            <Route path="evaluation" element={<EvaluationPage />} />
            <Route path="evaluation-preparation" element={<EvaluationPreparationPage />} />
            <Route path="evaluation-reports" element={<EvaluationReportsPage />} />
            <Route path="formalization" element={<FormalizationPage />} />
            <Route path="monitoring" element={<MonitoringPage />} />
            <Route path="statistics" element={<StatisticsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="form-templates" element={<FormTemplatesPage />} />
            <Route path="form-templates/create" element={<FormBuilderPage />} />
            <Route path="form-templates/:id/edit" element={<FormBuilderPage />} />
            <Route path="programs" element={<ProgramManagementPage />} />
            <Route path="partners" element={<PartnerManagementPage />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="parameters" element={<ParametersPage />} />
            <Route path="activity-sectors" element={<ActivitySectorsPage />} />
            <Route path="status-history" element={<StatusHistoryPage />} />
            <Route path="login-history" element={<LoginHistoryPage />} />
            <Route path="user-manual" element={<UserManualPage />} />
          </Route>
        
        {/* Fallback Route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AuthSessionListener>
    </Router>
  );
}

export default App;