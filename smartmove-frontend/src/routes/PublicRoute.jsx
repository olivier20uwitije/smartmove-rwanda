import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function PublicRoute() {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-muted">
        <LoadingSpinner label="Checking your session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    const target = location.state?.from || user?.role?.dashboardRoute || '/dashboard';
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
