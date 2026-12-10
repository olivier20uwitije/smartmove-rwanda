import { ArrowLeft, BusFront, CheckCircle2, ShieldCheck, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import Container from '../common/Container';
import Logo from './Logo';
import { BUS_IMAGES } from '../../utils/busImages';
import '../../styles/pages/auth-layout.css';

const BENEFITS = [
  'Search trips across routes and trusted bus operators.',
  'Compare fares, schedules and available seats clearly.',
  'Manage bookings and tickets in one secure account.',
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="sm-auth">
      <aside className="sm-auth__visual" aria-label="SmartMove travel">
        <img src={BUS_IMAGES.hero.src} alt={BUS_IMAGES.hero.alt} loading="eager" fetchpriority="high" decoding="async" />
        <div className="sm-auth__visual-overlay" />
        <div className="sm-auth__visual-inner">
          <Logo dark />
          <div className="sm-auth__visual-copy">
            <span className="sm-auth__kicker"><BusFront className="h-3.5 w-3.5" aria-hidden="true" /> SmartMove Rwanda</span>
            <h2 className="sm-auth__visual-title">Travel across Rwanda with confidence.</h2>
            <p className="sm-auth__visual-text">A modern platform for discovering routes, booking seats and managing travel with trusted transport operators.</p>
            <div className="sm-auth__benefits">
              {BENEFITS.map((benefit) => (
                <div key={benefit} className="sm-auth__benefit">
                  <span className="sm-auth__benefit-icon"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /></span>
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="sm-auth__visual-badge">
            <div className="sm-auth__mini">
              <ShieldCheck className="h-5 w-5 text-[#ffb87a]" aria-hidden="true" />
              <strong>Secure by design</strong>
              <span>Role-based access and protected account actions.</span>
            </div>
            <div className="sm-auth__mini">
              <TicketCheck className="h-5 w-5 text-[#ffb87a]" aria-hidden="true" />
              <strong>Digital travel</strong>
              <span>Bookings, tickets and trip information in one place.</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="sm-auth__panel">
        <div className="sm-auth__panel-top">
          <div className="sm-auth__mobile-logo"><Logo /></div>
          <Link to="/" className="sm-auth__back"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home</Link>
        </div>
        <div className="sm-auth__panel-main">
          <div className="sm-auth__card-wrap">
            <div className="sm-auth__card">
              <h1 className="sm-auth__title">{title}</h1>
              {subtitle && <p className="sm-auth__subtitle">{subtitle}</p>}
              <div className="sm-auth__content">{children}</div>
            </div>
            {footer && <div className="sm-auth__footer">{footer}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
