import React from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { LandingPage } from '@/pages/LandingPage';
import { StudentLoginPage } from '@/pages/StudentLoginPage';
import { StudentRegisterPage } from '@/pages/StudentRegisterPage';
import { AdminLoginPage } from '@/pages/AdminLoginPage';
import {
  ConfigErrorScreen,
  HelpInstructionsPage,
  NotFoundPage,
  PrivacyPolicyPage,
  TermsOfUsePage,
  UnauthorizedPage,
} from '@/pages/StaticPages';
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage';
import { JoinExamPage } from '@/pages/student/JoinExamPage';
import { ActiveExamPage } from '@/pages/student/ActiveExamPage';
import { StudentGeometryPage } from '@/pages/student/StudentGeometryPage';
import { SubmissionConfirmationPage } from '@/pages/student/SubmissionConfirmationPage';
import { StudentResultsPage } from '@/pages/student/StudentResultsPage';
import { StudentHistoryPage } from '@/pages/student/StudentHistoryPage';
import { StudentProfilePage } from '@/pages/student/StudentProfilePage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { ExamManagementPage } from '@/pages/admin/ExamManagementPage';
import { ExamEditorPage } from '@/pages/admin/ExamEditorPage';
import { QuestionBankPage } from '@/pages/admin/QuestionBankPage';
import { QuestionEditorPage } from '@/pages/admin/QuestionEditorPage';
import { StudentManagementPage } from '@/pages/admin/StudentManagementPage';
import { SubmissionManagementPage } from '@/pages/admin/SubmissionManagementPage';
import { ManualEvaluationPage } from '@/pages/admin/ManualEvaluationPage';
import { ResultManagementPage } from '@/pages/admin/ResultManagementPage';
import { AnalyticsPage } from '@/pages/admin/AnalyticsPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';

const AppRoutes: React.FC = () => {
  const { configError } = useAuth();

  if (configError) {
    return (
      <Layout hideSidebar>
        <ConfigErrorScreen message={configError} />
      </Layout>
    );
  }

  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<Layout hideSidebar><LandingPage /></Layout>} />
      <Route path="/login" element={<Layout hideSidebar><StudentLoginPage /></Layout>} />
      <Route path="/register" element={<Layout hideSidebar><StudentRegisterPage /></Layout>} />
      <Route path="/admin/login" element={<Layout hideSidebar><AdminLoginPage /></Layout>} />
      <Route path="/privacy" element={<Layout hideSidebar><PrivacyPolicyPage /></Layout>} />
      <Route path="/terms" element={<Layout hideSidebar><TermsOfUsePage /></Layout>} />
      <Route path="/help" element={<Layout hideSidebar><HelpInstructionsPage /></Layout>} />
      <Route path="/unauthorized" element={<Layout hideSidebar><UnauthorizedPage /></Layout>} />

      {/* Student Protected Routes */}
      <Route
        path="/student/dashboard"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><StudentDashboardPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/join"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><JoinExamPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/exam/:attemptId"
        element={<ProtectedRoute allowedRoles={['student']}><Layout hideSidebar><ActiveExamPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/geometry"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><StudentGeometryPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/submitted/:attemptId"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><SubmissionConfirmationPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/results"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><StudentResultsPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/history"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><StudentHistoryPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/student/profile"
        element={<ProtectedRoute allowedRoles={['student']}><Layout><StudentProfilePage /></Layout></ProtectedRoute>}
      />

      {/* Administrator Protected Routes */}
      <Route
        path="/admin/dashboard"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><AdminDashboardPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/exams"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><ExamManagementPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/exams/new"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><ExamEditorPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/exams/:examId/edit"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><ExamEditorPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/questions"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><QuestionBankPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/questions/new"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><QuestionEditorPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/questions/:questionId/edit"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><QuestionEditorPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/students"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><StudentManagementPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/submissions"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><SubmissionManagementPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/evaluate/:attemptId"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><ManualEvaluationPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/results"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><ResultManagementPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/analytics"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><AnalyticsPage /></Layout></ProtectedRoute>}
      />
      <Route
        path="/admin/settings"
        element={<ProtectedRoute allowedRoles={['admin']}><Layout><AdminSettingsPage /></Layout></ProtectedRoute>}
      />

      {/* Custom 404 */}
      <Route path="*" element={<Layout hideSidebar><NotFoundPage /></Layout>} />
    </Routes>
  );
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  return (
    <HashRouter>
      <ScrollToTop />
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  );
};

export default App;
