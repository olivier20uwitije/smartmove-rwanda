import { BusFront } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_NAME } from '../../utils/constants';

export default function Logo({ dark = false, className = '' }) {
  return (
    <Link
      to="/"
      aria-label={`${APP_NAME} home`}
      className={`group inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-secondary-500/25 ${className}`}
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm transition group-hover:-translate-y-0.5 ${
          dark ? 'bg-white/10 text-secondary-300' : 'bg-primary-900 text-secondary-300'
        }`}
      >
        <BusFront className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="leading-none">
        <span
          className={`block font-display text-lg font-extrabold tracking-tight ${
            dark ? 'text-white' : 'text-primary-900'
          }`}
        >
          SmartMove
        </span>
        <span
          className={`mt-1 block text-[10px] font-bold uppercase tracking-[0.32em] ${
            dark ? 'text-secondary-300' : 'text-secondary-600'
          }`}
        >
          Rwanda
        </span>
      </span>
    </Link>
  );
}
