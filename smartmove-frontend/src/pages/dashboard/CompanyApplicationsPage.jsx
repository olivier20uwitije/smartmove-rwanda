import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Textarea from '../../components/common/Textarea';
import ErrorMessage from '../../components/common/ErrorMessage';
import Modal from '../../components/common/Modal';
import DataTable from '../../components/dashboard/DataTable';
import StatusBadge from '../../components/dashboard/StatusBadge';
import { formatDate, formatDateTime } from '../../utils/format';
import * as registrationService from '../../services/registration.service';
import '../../styles/pages/company-applications-page.css';

const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED'];

function Detail({ label, value }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-primary-400">{label}</p>
      <p className="mt-0.5 break-words text-sm text-primary-700">{value || 'â€”'}</p>
    </div>
  );
}

export default function CompanyApplicationsPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await registrationService.listCompanyApplications({
        page,
        limit: 10,
        ...(status ? { status } : {}),
        ...(search ? { search } : {}),
      });
      setItems(result.items || []);
      setPagination(result.pagination || { page, total: 0, totalPages: 1 });
    } catch (requestError) {
      setItems([]);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    load();
  }, [load]);

  function openReview(application, decision) {
    setDialog({ application, decision });
    setNotes('');
    setDialogError('');
  }

  async function submitReview() {
    if (!dialog) return;
    setSaving(true);
    setDialogError('');
    try {
      await registrationService.reviewCompanyApplication(dialog.application.id, {
        decision: dialog.decision,
        notes: notes.trim(),
      });
      setNotice(
        `${dialog.application.companyName} was ${dialog.decision === 'APPROVED' ? 'approved' : 'rejected'}.`,
      );
      setDialog(null);
      await load();
    } catch (requestError) {
      setDialogError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      key: 'companyName',
      label: 'Company',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-56 truncate font-semibold text-primary-900">{row.companyName}</p>
          <p className="mt-0.5 max-w-56 truncate text-xs text-primary-400">
            {row.registrationNumber}
          </p>
        </div>
      ),
    },
    {
      key: 'owner',
      label: 'Owner',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-48 truncate font-medium text-primary-700">{row.ownerName || 'â€”'}</p>
          <p className="mt-0.5 max-w-48 truncate text-xs text-primary-400">{row.ownerEmail || 'â€”'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Company contact',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-48 truncate text-primary-700">{row.companyEmail || 'â€”'}</p>
          <p className="mt-0.5 max-w-48 truncate text-xs text-primary-400">
            {row.companyPhone || 'â€”'}
          </p>
        </div>
      ),
    },
    {
      key: 'companyAddress',
      label: 'Address',
      render: (row) => <span className="block max-w-44 truncate">{row.companyAddress || 'â€”'}</span>,
    },
    {
      key: 'createdAt',
      label: 'Submitted',
      render: (row) => formatDate(row.createdAt),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        row.status === 'PENDING' ? (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => openReview(row, 'APPROVED')}
              className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => openReview(row, 'REJECTED')}
              className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
            >
              Reject
            </button>
          </div>
        ) : row.reviewedAt ? (
          <span className="text-xs text-primary-400">{formatDateTime(row.reviewedAt)}</span>
        ) : (
          <span className="text-primary-300">â€”</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
            Company applications
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-primary-500">
            Review transport company applications. Approving creates the company, activates the
            owner account and links the owner as staff.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && <ErrorMessage message={error} onRetry={load} />}

      <section className="overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
        <div className="flex flex-col gap-2 border-b border-primary-100 p-3 sm:flex-row sm:items-center sm:p-4">
          <div className="flex-1 sm:max-w-md">
            <Input
              icon={Search}
              placeholder="Search company, registration or email"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label="Search applications"
            />
          </div>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-11 rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option.charAt(0) + option.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
          <span className="text-xs font-medium text-primary-400 sm:ml-auto">
            {pagination.total ?? items.length} application
            {(pagination.total ?? items.length) === 1 ? '' : 's'}
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          emptyTitle="No company applications found"
          emptyMessage={
            search || status
              ? 'Try changing your search or status filter.'
              : 'New company applications will appear here.'
          }
        />

        {(pagination.totalPages || 1) > 1 && (
          <div className="flex flex-col gap-2 border-t border-primary-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-primary-400">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                disabled={!pagination.hasPrevious && page <= 1}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((value) => value + 1)}
                disabled={!pagination.hasNext}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={dialog?.decision === 'APPROVED' ? 'Approve application' : 'Reject application'}
        description={
          dialog
            ? `${dialog.application.companyName} Â· ${dialog.application.registrationNumber}`
            : undefined
        }
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setDialog(null)} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant={dialog?.decision === 'APPROVED' ? 'secondary' : 'accent'}
              onClick={submitReview}
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : dialog?.decision === 'APPROVED'
                  ? 'Approve company'
                  : 'Reject application'}
            </Button>
          </div>
        }
      >
        {dialog && (
          <div className="space-y-4">
            {dialogError && <ErrorMessage title="Review failed" message={dialogError} />}

            <div className="grid gap-3 rounded-2xl bg-surface-muted p-4 sm:grid-cols-2">
              <Detail label="Owner" value={dialog.application.ownerName} />
              <Detail label="Owner email" value={dialog.application.ownerEmail} />
              <Detail label="Company email" value={dialog.application.companyEmail} />
              <Detail label="Company phone" value={dialog.application.companyPhone} />
              <Detail label="Address" value={dialog.application.companyAddress} />
              <Detail
                label="Submitted"
                value={formatDateTime(dialog.application.createdAt)}
              />
            </div>

            {dialog.application.companyDescription && (
              <Detail label="Description" value={dialog.application.companyDescription} />
            )}
            {dialog.application.supportingInformation && (
              <Detail label="Supporting information" value={dialog.application.supportingInformation} />
            )}

            <Textarea
              label={dialog.decision === 'APPROVED' ? 'Review notes (optional)' : 'Reason / notes'}
              rows={3}
              placeholder={
                dialog.decision === 'APPROVED'
                  ? 'Add any internal notes about this approval.'
                  : 'Explain why this application is being rejected.'
              }
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />

            <p className="text-xs leading-5 text-primary-400">
              {dialog.decision === 'APPROVED'
                ? 'Approving activates the owner account and grants company owner access.'
                : 'Rejecting keeps the owner account blocked. The owner is notified in-app.'}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
