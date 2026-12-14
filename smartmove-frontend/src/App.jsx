import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import MainLayout from './components/layout/MainLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicRoute from './routes/PublicRoute';
import Home from './pages/Home';
import Trips from './pages/Trips';
import RoutesPage from './pages/Routes';
import About from './pages/About';
import Contact from './pages/Contact';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import RegisterPassenger from './pages/auth/RegisterPassenger';
import RegisterCompany from './pages/auth/RegisterCompany';
import RegisterStaff from './pages/auth/RegisterStaff';
import RegisterAdministration from './pages/auth/RegisterAdministration';
import RegistrationPending from './pages/auth/RegistrationPending';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';
import NotFound from './pages/NotFound';
import DashboardRedirect from './pages/dashboard/DashboardRedirect';
import RoleLanding from './pages/dashboard/RoleLanding';
import ResourcePage from './pages/dashboard/ResourcePage';
import ProfilePage from './pages/dashboard/ProfilePage';
import NotificationsPage from './pages/dashboard/NotificationsPage';
import VerifyTicketPage from './pages/dashboard/VerifyTicketPage';
import CompanyApplicationsPage from './pages/dashboard/CompanyApplicationsPage';
import InvitationsPage from './pages/dashboard/InvitationsPage';
import TravelIntelligencePage from './pages/dashboard/TravelIntelligencePage';
import AvailabilityPage from './pages/dashboard/AvailabilityPage';
import ReconciliationPage from './pages/dashboard/ReconciliationPage';
import PaymentSettingsPage from './pages/dashboard/PaymentSettingsPage';
import BookTrip from './pages/BookTrip';
import OfflineGate from './pwa/OfflineGate';

const PAGE_TITLES = {
  '/': 'SmartMove Rwanda | Travel Across Rwanda with Confidence',
  '/trips': 'Find Trips | SmartMove Rwanda',
  '/routes': 'Bus Routes | SmartMove Rwanda',
  '/about': 'About Us | SmartMove Rwanda',
  '/contact': 'Contact | SmartMove Rwanda',
  '/login': 'Login | SmartMove Rwanda',
  '/register': 'Create Account | SmartMove Rwanda',
  '/forgot-password': 'Reset Password | SmartMove Rwanda',
  '/reset-password': 'Choose a New Password | SmartMove Rwanda',
  '/register/pending': 'Application Pending | SmartMove Rwanda',
};

function TitleManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    let title = PAGE_TITLES[pathname];
    if (!title && pathname.startsWith('/dashboard')) {
      title = 'Dashboard | SmartMove Rwanda';
    }
    if (!title && pathname.startsWith('/book')) {
      title = 'Book Trip | SmartMove Rwanda';
    }
    if (!title && pathname.startsWith('/register')) {
      title = 'Create Account | SmartMove Rwanda';
    }
    document.title = title || 'Page Not Found | SmartMove Rwanda';
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <OfflineGate>
          <TitleManager />
          <Routes>
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/register/passenger" element={<RegisterPassenger />} />
            <Route path="/register/company" element={<RegisterCompany />} />
          </Route>

          <Route path="/register/staff-invitation" element={<RegisterStaff />} />
          <Route path="/register/administration" element={<RegisterAdministration />} />
          <Route path="/register/pending" element={<RegistrationPending />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardRedirect />} />
            <Route path="/dashboard/:rolePath" element={<DashboardLayout />}>
              <Route index element={<RoleLanding />} />
              <Route path="verify" element={<VerifyTicketPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="company-applications" element={<CompanyApplicationsPage />} />
              <Route path="invitations" element={<InvitationsPage />} />
              <Route path="intelligence" element={<TravelIntelligencePage />} />
              <Route path="availability" element={<AvailabilityPage />} />
              <Route path="reconciliation" element={<ReconciliationPage />} />
              <Route path="payment-settings" element={<PaymentSettingsPage />} />
              <Route path=":resource" element={<ResourcePage />} />
            </Route>
          </Route>

          <Route element={<MainLayout />}>
            <Route index element={<Home />} />
            <Route path="trips" element={<Trips />} />
            <Route path="book/:scheduleId" element={<BookTrip />} />
            <Route path="routes" element={<RoutesPage />} />
            <Route path="about" element={<About />} />
            <Route path="contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        </OfflineGate>
      </AuthProvider>
    </BrowserRouter>
  );
}
