import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import Container from '../common/Container';
import Logo from './Logo';
import useApiHealth from '../../hooks/useApiHealth';
import { NAV_LINKS } from '../../utils/constants';
import '../../styles/pages/footer.css';

const FOOTER_LINKS = [
  ...NAV_LINKS,
  { label: 'Login', to: '/login' },
  { label: 'Register', to: '/register' },
];

const SERVICE_LINKS = [
  { label: 'Search trips', to: '/trips' },
  { label: 'Browse routes', to: '/routes' },
  { label: 'Plan a booking', to: '/trips' },
  { label: 'Help & contact', to: '/contact' },
];

export default function Footer() {
  const apiStatus = useApiHealth();
  const year = new Date().getFullYear();

  return (
    <footer className="sm-footer">
      <Container>
        <div className="sm-footer__main">
          <div className="sm-footer__brand">
            <Logo dark />
            <span className="sm-footer__eyebrow" style={{ marginTop: '1.25rem' }}>Travel smarter in Rwanda</span>
            <p>SmartMove Rwanda connects passengers with trusted bus operators for safer, clearer and more convenient intercity travel.</p>
            <div className="sm-footer__status" aria-label={`API ${apiStatus || 'unknown'}`}>
              <span className="sm-footer__dot" style={apiStatus === 'offline' ? { background: '#f87171', boxShadow: '0 0 0 4px rgba(248,113,113,.12)' } : undefined} />
              <span>{apiStatus === 'online' ? 'Service online' : apiStatus === 'offline' ? 'Service reconnecting' : 'Checking service'}</span>
            </div>
          </div>

          <div>
            <h3 className="sm-footer__title">Company</h3>
            <ul className="sm-footer__links">
              {FOOTER_LINKS.map((link) => <li key={link.to}><Link to={link.to}>{link.label}</Link></li>)}
            </ul>
          </div>

          <div>
            <h3 className="sm-footer__title">Services</h3>
            <ul className="sm-footer__links">
              {SERVICE_LINKS.map((link) => <li key={link.label}><Link to={link.to}>{link.label}</Link></li>)}
            </ul>
          </div>

          <div>
            <h3 className="sm-footer__title">Contact</h3>
            <ul className="sm-footer__contact">
              <li><MapPin className="h-4 w-4" aria-hidden="true" /><span>Kigali, Rwanda<br /><span style={{ color: '#9fb0c5', fontSize: '.78rem' }}>Serving routes nationwide</span></span></li>
              <li><Phone className="h-4 w-4" aria-hidden="true" /><span>+250 788 000 000</span></li>
              <li><Mail className="h-4 w-4" aria-hidden="true" /><span>support@smartmove.rw</span></li>
            </ul>
          </div>
        </div>

        <div className="sm-footer__bottom">
          <p className="sm-footer__copy">© {year} SmartMove Rwanda. All rights reserved.</p>
          <p className="sm-footer__note">Safe, simple and reliable bus travel.</p>
        </div>
      </Container>
    </footer>
  );
}
