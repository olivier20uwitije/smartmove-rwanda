import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, LogOut, Menu, Settings, UserRound } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import PwaInstallButton from '../../pwa/PwaInstallButton';
import { getRoleDashboardPath } from '../../utils/roleRoutes';
import { getInitials } from '../../utils/format';

export default function Header({ onMenu }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const currentNav = [...(user?.navigation || [])]
    .filter((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0];

  const title = location.pathname.endsWith('/profile')
    ? 'My profile'
    : location.pathname.endsWith('/notifications')
      ? 'Notifications'
      : currentNav?.label || user?.role?.shortLabel || 'Dashboard';

  const dashboardPath = getRoleDashboardPath(user?.role?.key);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sm-dash-topbar">
      <div className="sm-dash-topbar__inner">
        <div className="sm-dash-topbar__left">
          <button type="button" onClick={onMenu} className="sm-dash-menu" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="sm-dash-role">{user?.role?.shortLabel}</p>
            <h1 className="sm-dash-title">{title}</h1>
          </div>
        </div>

        <div className="sm-dash-topbar__right">
          <PwaInstallButton iconOnly className="sm-dash-iconbtn" />
          <Link to={`${dashboardPath}/notifications`} className="sm-dash-iconbtn" aria-label="Notifications">
            <Bell className="h-4 w-4" />
          </Link>

          <div className="relative" ref={menuRef}>
            <button type="button" onClick={() => setMenuOpen((value) => !value)} className="sm-dash-user" aria-haspopup="menu" aria-expanded={menuOpen}>
              <span className="sm-dash-avatar">{getInitials(user?.fullName)}</span>
              <span className="sm-dash-user__name">{user?.fullName}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {menuOpen && (
              <div className="sm-dash-menu-panel" role="menu">
                <Link to={`${dashboardPath}/profile`} onClick={() => setMenuOpen(false)} className="sm-dash-menu-item">
                  <UserRound className="h-4 w-4" /> My profile
                </Link>
                <Link to={`${dashboardPath}/notifications`} onClick={() => setMenuOpen(false)} className="sm-dash-menu-item">
                  <Bell className="h-4 w-4" /> Notifications
                </Link>
                <Link to={`${dashboardPath}/profile`} onClick={() => setMenuOpen(false)} className="sm-dash-menu-item">
                  <Settings className="h-4 w-4" /> Account settings
                </Link>
                <button type="button" onClick={handleLogout} className="sm-dash-menu-item is-danger">
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
