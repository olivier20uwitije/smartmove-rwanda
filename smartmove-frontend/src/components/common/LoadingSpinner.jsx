import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', className = '' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 py-12 text-center ${className}`}
    >
      <Loader2 className="h-7 w-7 animate-spin text-secondary-500" aria-hidden="true" />
      <span className="text-sm font-medium text-primary-500">{label}</span>
    </div>
  );
}
