import { getIcon } from '../../utils/icons';
import { formatCurrency } from '../../utils/format';

const TONES = {
  blue: 'bg-secondary-50 text-secondary-700',
  sky: 'bg-sky-50 text-sky-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
  violet: 'bg-violet-50 text-violet-700',
  slate: 'bg-slate-100 text-slate-700',
};

export default function StatsCard({ stat }) {
  const Icon = getIcon(stat.icon);
  const value = stat.format === 'currency' ? formatCurrency(stat.value) : stat.value;

  return (
    <article className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-primary-400">
            {stat.label}
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold tracking-tight text-primary-900">
            {value}
          </p>
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            TONES[stat.tone] || TONES.blue
          }`}
        >
          <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
      </div>
      {stat.hint && <p className="mt-3 text-xs leading-5 text-primary-500">{stat.hint}</p>}
    </article>
  );
}
