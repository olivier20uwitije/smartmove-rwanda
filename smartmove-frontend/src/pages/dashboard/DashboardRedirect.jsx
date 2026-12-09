import { Navigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { getRoleDashboardPath } from '../../utils/roleRoutes';
import '../../styles/pages/dashboard-redirect.css';

export default function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getRoleDashboardPath(user?.role?.key)} replace />;
}
