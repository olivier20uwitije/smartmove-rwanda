import { Navigate, Outlet } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

export default function RoleBasedRoute({ roles = [] }) {
  const { user } = useAuth();
  const allowed = roles.length === 0 || roles.includes(user?.role?.key);

  if (!allowed) {
    return <Navigate to={user?.role?.dashboardRoute || '/login'} replace />;
  }

  return <Outlet />;
}
