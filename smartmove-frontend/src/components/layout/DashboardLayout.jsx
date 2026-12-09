import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { getRoleSegment } from '../../utils/roleRoutes';
import Sidebar from './Sidebar';
import Header from './Header';
import '../../styles/pages/dashboard-layout.css';

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { rolePath } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  const expectedSegment = getRoleSegment(user?.role?.key);
  if (expectedSegment && rolePath !== expectedSegment) {
    return <Navigate to={user.role.dashboardRoute} replace />;
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="sm-dashboard flex min-h-screen bg-[#f5f7fa]">
      <Sidebar user={user} open={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={handleLogout} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenu={() => setSidebarOpen(true)} />
        <main className="sm-dash-main flex-1">
          <div className="sm-dash-container">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
