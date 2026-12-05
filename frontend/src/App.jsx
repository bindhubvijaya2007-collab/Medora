import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, homePathForRole } from './context/AuthContext';
import PublicLayout from './components/layout/PublicLayout';
import AuthLayout from './components/layout/AuthLayout';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';

import LandingPage from './pages/public/LandingPage';
import HelpPage from './pages/public/HelpPage';
import { PrivacyPage, TermsPage, DisclaimerPage } from './pages/public/LegalPage';
import { UnauthorizedPage, NotFoundPage } from './pages/public/StatusPages';

import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/auth/PasswordPages';
import VerifyEmailPage from './pages/auth/VerifyEmailPage';

import PatientDashboard from './pages/patient/PatientDashboard';
import HealthProfilePage from './pages/patient/HealthProfilePage';
import AllergyManagementPage from './pages/patient/AllergyManagementPage';
import MedicineCheckerPage from './pages/patient/MedicineCheckerPage';
import InteractionCheckerPage from './pages/patient/InteractionCheckerPage';
import DuplicationDetectorPage from './pages/patient/DuplicationDetectorPage';
import HealthScreeningPage from './pages/patient/HealthScreeningPage';
import ReportsPage from './pages/patient/ReportsPage';
import PharmacyLocatorPage from './pages/patient/PharmacyLocatorPage';
import OfflineRecordsPage from './pages/patient/OfflineRecordsPage';
import RemindersPage from './pages/patient/RemindersPage';
import NotificationsPage from './pages/patient/NotificationsPage';
import ReviewsPage from './pages/patient/ReviewsPage';
import SettingsPage from './pages/patient/SettingsPage';

import ProfessionalDashboard from './pages/professional/ProfessionalDashboard';
import PatientRecordsPage from './pages/professional/PatientRecordsPage';
import PatientRecordPage from './pages/professional/PatientRecordPage';
import ProfessionalReviewsPage from './pages/professional/ProfessionalReviewsPage';

import AdminDashboard from './pages/admin/AdminDashboard';

function AppIndex() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === 'patient') return <PatientDashboard />;
  return <Navigate to={homePathForRole(user.role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/disclaimer" element={<DisclaimerPage />} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
      </Route>

      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<AppIndex />} />
          <Route path="settings" element={<SettingsPage />} />

          <Route element={<ProtectedRoute roles={['patient']} />}>
            <Route path="profile" element={<HealthProfilePage />} />
            <Route path="allergies" element={<AllergyManagementPage />} />
            <Route path="medicine-checker" element={<MedicineCheckerPage />} />
            <Route path="interactions" element={<InteractionCheckerPage />} />
            <Route path="duplication" element={<DuplicationDetectorPage />} />
            <Route path="screening" element={<HealthScreeningPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="pharmacy" element={<PharmacyLocatorPage />} />
            <Route path="offline" element={<OfflineRecordsPage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['doctor', 'pharmacist']} />}>
            <Route path="professional" element={<ProfessionalDashboard />} />
            <Route path="professional/patients" element={<PatientRecordsPage />} />
            <Route path="professional/patients/:id" element={<PatientRecordPage />} />
            <Route path="professional/reviews" element={<ProfessionalReviewsPage />} />
          </Route>

          <Route element={<ProtectedRoute roles={['admin']} />}>
            <Route path="admin" element={<AdminDashboard />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
