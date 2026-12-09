import { Activity } from 'lucide-react';
import { timeAgo } from '../../utils/format';

export default function RecentBookings({ activities = [] }) {
  return (
    <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-primary-900">Recent activity</h2>
        <Activity className="h-4 w-4 text-primary-400" aria-hidden="true" />
      </div>

      {activities.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-primary-200 py-8 text-center text-xs text-primary-400">
          No recent activity.
        </p>
      ) : (
        <ol className="mt-4 space-y-4">
          {activities.slice(0, 6).map((activity) => (
            <li key={activity.id} className="flex gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-secondary-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold capitalize text-primary-900">
                  {activity.title}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-primary-500">
                  {activity.description}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-primary-400">{timeAgo(activity.time)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
