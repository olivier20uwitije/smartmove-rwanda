import { Inbox } from 'lucide-react';
import LoadingSpinner from '../common/LoadingSpinner';

export default function DataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  loading = false,
  emptyTitle = 'Nothing here yet',
  emptyMessage = 'Records will appear here when they are available.',
}) {
  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <LoadingSpinner label="Loading records..." />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-400">
          <Inbox className="h-6 w-6" aria-hidden="true" />
        </span>
        <h3 className="mt-4 font-display text-base font-bold text-primary-900">{emptyTitle}</h3>
        <p className="mt-1 max-w-sm text-sm leading-6 text-primary-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-primary-100 bg-surface-muted">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-primary-400"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-primary-50">
          {rows.map((row, index) => (
            <tr key={row[rowKey] ?? index} className="transition hover:bg-surface-muted/60">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3.5 align-middle text-primary-600">
                  {column.render ? column.render(row) : row[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
