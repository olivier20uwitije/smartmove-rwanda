import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, Phone } from 'lucide-react';
import Button from '../common/Button';
import Container from '../common/Container';
import Logo from './Logo';
import PwaInstallButton from '../../pwa/PwaInstallButton';
import { NAV_LINKS } from '../../utils/constants';
import '../../styles/pages/navbar.css';

function navLinkClasses({ isActive }) {
  return `sm-nav__link ${isActive ? 'is-active' : ''}`;
}

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setIsOpen(false); }, [location.pathname]);
  useEffect(() => {
    function handleKeyDown(event) { if (event.key === 'Escape') setIsOpen(false); }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <header className="sm-nav">
      <div className="sm-nav__topbar">
        <Container>
          <div className="sm-nav__topbar-inner">
            <span>Reliable intercity bus booking across Rwanda</span>
            <span className="sm-nav__topbar-right"><Phone className="h-3.5 w-3.5" aria-hidden="true" /> Support: +250 788 000 000</span>
          </div>
        </Container>
      </div>
      <Container>
        <div className="sm-nav__main">
          <Logo />
          <nav className="sm-nav__links" aria-label="Main navigation">
            {NAV_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} className={navLinkClasses} end={link.to === '/'}>
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="sm-nav__actions">
            <PwaInstallButton variant="ghost" size="sm" />
            <Button to="/login" variant="ghost" size="sm">Login</Button>
            <Button to="/trips" variant="primary" size="sm">Book a Trip</Button>
          </div>
          <button type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} aria-controls="mobile-menu" aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'} className="sm-nav__mobile-toggle">
            {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </Container>
      {isOpen && (
        <div id="mobile-menu" className="sm-nav__mobile">
          <Container>
            <nav className="sm-nav__mobile-links" aria-label="Mobile navigation">
              {NAV_LINKS.map((link) => (
                <NavLink key={link.to} to={link.to} end={link.to === '/'} className={({ isActive }) => `sm-nav__mobile-link ${isActive ? 'is-active' : ''}`}>
                  {link.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3">
              <PwaInstallButton variant="outline" className="w-full" />
            </div>
            <div className="sm-nav__mobile-actions">
              <Button to="/login" variant="outline" className="w-full">Login</Button>
              <Button to="/trips" variant="primary" className="w-full">Book a Trip</Button>
            </div>
            <p className="sm-nav__mobile-note">
              <Link to="/trips">Search available trips</Link> across Rwanda.
            </p>
          </Container>
        </div>
      )}
    </header>
  );
}
