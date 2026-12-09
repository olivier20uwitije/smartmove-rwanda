import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function ProtectedRoute() {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-muted">
        <LoadingSpinner label="Restoring your secure session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const dashboardRoute = user?.role?.dashboardRoute;
  if (dashboardRoute && location.pathname === '/dashboard') {
    return <Navigate to={dashboardRoute} replace />;
  }

  return <Outlet />;
}
