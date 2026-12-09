import { NavLink, Link } from 'react-router-dom';
import { Home, LogOut, X } from 'lucide-react';
import Logo from './Logo';
import { getIcon } from '../../utils/icons';
import { getInitials } from '../../utils/format';
import '../../styles/pages/sidebar.css';

export default function Sidebar({ user, open, onClose, onLogout }) {
  const navigation = user?.navigation || [];

  return (
    <>
      <button type="button" aria-label="Close navigation" onClick={onClose} className={`fixed inset-0 z-30 bg-primary-950/50 backdrop-blur-sm transition lg:hidden ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <aside className={`sm-sidebar fixed inset-y-0 left-0 z-40 flex w-[290px] flex-col transition-transform duration-300 lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="sm-sidebar__brand">
          <Logo dark />
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-lg text-primary-300 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Close sidebar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="sm-sidebar__profile">
          <p className="sm-sidebar__role">{user?.role?.label}</p>
          <p className="sm-sidebar__name">{user?.fullName}</p>
          {user?.company?.name && <p className="sm-sidebar__company">{user.company.name}</p>}
        </div>

        <nav className="sm-sidebar__nav">
          {navigation.map((item) => {
            const Icon = getIcon(item.icon);
            return (
              <NavLink key={`${item.label}-${item.to}`} to={item.to} end={item.end} onClick={onClose} className={({ isActive }) => `sm-sidebar__link ${isActive ? 'is-active' : ''}`}>
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sm-sidebar__footer">
          <Link to="/" className="sm-sidebar__footer-link">
            <Home className="h-4 w-4" /> Public website
          </Link>
          <button type="button" onClick={onLogout} className="sm-sidebar__footer-link is-danger">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
          <div className="sm-sidebar__user">
            <span className="sm-sidebar__avatar">{getInitials(user?.fullName)}</span>
            <div className="min-w-0">
              <p className="sm-sidebar__user-name">{user?.fullName}</p>
              <p className="sm-sidebar__user-email">{user?.email}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
