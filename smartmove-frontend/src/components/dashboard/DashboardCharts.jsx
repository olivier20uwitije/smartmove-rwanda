import { formatCurrency } from '../../utils/format';

const TONES = {
  emerald: 'bg-emerald-500',
  sky: 'bg-secondary-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  slate: 'bg-primary-500',
};

function Chart({ chart }) {
  const data = chart.data || [];
  const max = Math.max(...data.map((item) => Number(item.value) || 0), 1);
  const currency = data.some((item) => item.format === 'currency');

  return (
    <article className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold text-primary-900">{chart.title}</h3>
          <p className="mt-1 text-xs text-primary-400">Last 7 days</p>
        </div>
      </div>

      {data.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-primary-200 py-8 text-center text-xs text-primary-400">
          No chart data yet.
        </p>
      ) : (
        <div className="mt-6 flex h-40 items-end gap-2 sm:gap-3">
          {data.map((item, index) => {
            const height = Math.max(4, (Number(item.value) / max) * 100);
            return (
              <div key={`${item.label}-${index}`} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                <span className="text-[10px] font-semibold text-primary-500">
                  {currency ? formatCurrency(item.value) : item.value}
                </span>
                <div className="flex h-28 w-full items-end rounded-lg bg-surface-subtle">
                  <div
                    className={`w-full rounded-lg ${TONES[chart.tone] || TONES.sky}`}
                    style={{ height: `${height}%` }}
                    title={`${item.label}: ${item.value}`}
                  />
                </div>
                <span className="w-full truncate text-center text-[10px] font-medium text-primary-400">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

export default function DashboardCharts({ charts = [] }) {
  if (charts.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {charts.map((chart) => (
        <Chart key={chart.key} chart={chart} />
      ))}
    </div>
  );
}
