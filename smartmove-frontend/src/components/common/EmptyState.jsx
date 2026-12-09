import { SearchX } from 'lucide-react';

export default function EmptyState({
  icon: Icon = SearchX,
  title = 'No results found',
  description = 'Try adjusting your search filters and try again.',
  action,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary-200 bg-surface-muted px-6 py-14 text-center ${className}`}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-primary-400 shadow-card">
        <Icon className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-display text-lg font-bold text-primary-900">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-primary-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
