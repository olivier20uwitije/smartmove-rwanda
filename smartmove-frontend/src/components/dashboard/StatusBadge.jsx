const TONES = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  warning: 'bg-amber-50 text-amber-700 ring-amber-100',
  danger: 'bg-rose-50 text-rose-700 ring-rose-100',
  info: 'bg-secondary-50 text-secondary-700 ring-secondary-100',
  neutral: 'bg-primary-50 text-primary-600 ring-primary-100',
};

const SUCCESS = ['SUCCESS', 'CONFIRMED', 'ACTIVE', 'VALID', 'APPROVED', 'PROCESSED', 'VERIFIED', 'RESOLVED', 'ARRIVED', 'ACCEPTED'];
const WARNING = ['PENDING', 'REQUESTED', 'IN_PROGRESS', 'BOARDING', 'SCHEDULED', 'OPEN', 'MAINTENANCE'];
const DANGER = ['FAILED', 'CANCELLED', 'REJECTED', 'REFUNDED', 'USED', 'INACTIVE', 'SOFT_DELETED', 'ALREADY_USED', 'UNPAID', 'INVALID', 'REVOKED', 'EXPIRED', 'SUSPENDED'];

function statusTone(status) {
  const value = String(status || '').toUpperCase();
  if (SUCCESS.includes(value)) return 'success';
  if (WARNING.includes(value)) return 'warning';
  if (DANGER.includes(value)) return 'danger';
  if (['DEPARTED', 'CLOSED', 'COMPLETED'].includes(value)) return 'info';
  return 'neutral';
}

export default function StatusBadge({ status, className = '' }) {
  const label = String(status || 'unknown').replaceAll('_', ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ring-1 ring-inset ${
        TONES[statusTone(status)]
      } ${className}`}
    >
      {label}
    </span>
  );
}
