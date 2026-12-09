import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, RefreshCw, UserPlus } from 'lucide-react';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Select from '../../components/common/Select';
import ErrorMessage from '../../components/common/ErrorMessage';
import Modal from '../../components/common/Modal';
import DataTable from '../../components/dashboard/DataTable';
import StatusBadge from '../../components/dashboard/StatusBadge';
import useAuth from '../../hooks/useAuth';
import { formatDateTime } from '../../utils/format';
import * as registrationService from '../../services/registration.service';
import * as dashboardService from '../../services/dashboard.service';
import '../../styles/pages/invitations-page.css';

const STATUS_OPTIONS = ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED'];

const COMPANY_SCOPED_ROLES = new Set([
  'COMPANY_MANAGER',
  'BOOKING_AGENT',
  'TICKET_AGENT',
  'DRIVER',
  'CONDUCTOR',
  'FINANCE_OFFICER',
  'CUSTOMER_SUPPORT',
]);

const STAFF_ROLES = [
  { value: 'COMPANY_MANAGER', label: 'Company Manager' },
  { value: 'BOOKING_AGENT', label: 'Booking Agent' },
  { value: 'TICKET_AGENT', label: 'Ticket Agent' },
  { value: 'DRIVER', label: 'Driver' },
  { value: 'CONDUCTOR', label: 'Conductor' },
  { value: 'FINANCE_OFFICER', label: 'Finance Officer' },
  { value: 'CUSTOMER_SUPPORT', label: 'Customer Support' },
  { value: 'SYSTEM_AUDITOR', label: 'System Auditor' },
];

const OWNER_ROLES = STAFF_ROLES.filter((role) => role.value !== 'SYSTEM_AUDITOR');
const MANAGER_ROLES = STAFF_ROLES.filter((role) =>
  ['BOOKING_AGENT', 'TICKET_AGENT', 'DRIVER', 'CONDUCTOR', 'FINANCE_OFFICER', 'CUSTOMER_SUPPORT'].includes(
    role.value,
  ),
);

function buildInviteLink(result) {
  if (!result?.token || !result?.registerPath) return '';
  return `${window.location.origin}${result.registerPath}?token=${result.token}`;
}

export default function InvitationsPage() {
  const { user, hasRole } = useAuth();
  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const isAdmin = isSuperAdmin || hasRole('ADMIN');
  const isOwner = hasRole('TRANSPORT_COMPANY_OWNER');
  const isManager = hasRole('COMPANY_MANAGER');

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [companies, setCompanies] = useState([]);
  const [companiesLoading, setCompaniesLoading] = useState(false);
  const [companiesError, setCompaniesError] = useState('');

  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState({ email: '', role: '', companyId: '', expiresInHours: 72 });
  const [fields, setFields] = useState({});
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const availableRoles = useMemo(() => {
    if (dialog?.mode === 'admin') {
      return [{ value: 'ADMIN', label: 'Platform Administrator' }];
    }
    if (isAdmin) return STAFF_ROLES;
    if (isOwner) return OWNER_ROLES;
    if (isManager) return MANAGER_ROLES;
    return [];
  }, [dialog, isAdmin, isOwner, isManager]);

  const selectedRole = form.role;
  const needsCompany = isAdmin && COMPANY_SCOPED_ROLES.has(selectedRole);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await registrationService.listInvitations({
        page,
        limit: 10,
        ...(status ? { status } : {}),
      });
      setItems(data.items || []);
      setPagination(data.pagination || { page, total: 0, totalPages: 1 });
    } catch (requestError) {
      setItems([]);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setCompaniesLoading(true);
    setCompaniesError('');
    dashboardService
      .getResource('companies', { limit: 50 })
      .then((data) => {
        if (!active) return;
        setCompanies(data.items || []);
      })
      .catch((requestError) => {
        if (!active) return;
        setCompaniesError(requestError.message);
      })
      .finally(() => {
        if (active) setCompaniesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  function openInvite(mode = 'invite') {
    const firstRole = mode === 'admin' ? 'ADMIN' : availableRoles[0]?.value || '';
    setDialog({ mode });
    setForm({ email: '', role: firstRole, companyId: '', expiresInHours: 72 });
    setFields({});
    setDialogError('');
    setResult(null);
    setCopied(false);
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFields((current) => ({ ...current, [field]: undefined }));
    setDialogError('');
  }

  async function submitInvite(event) {
    event.preventDefault();
    const nextFields = {};

    if (!form.email.trim()) {
      nextFields.email = 'Enter the email address to invite.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextFields.email = 'Enter a valid email address.';
    }

    if (!form.role) {
      nextFields.role = 'Choose a role for this invitation.';
    }

    if (needsCompany && !form.companyId) {
      nextFields.companyId = 'Choose the transport company for this role.';
    }

    if (!form.expiresInHours || Number(form.expiresInHours) < 1) {
      nextFields.expiresInHours = 'Enter at least 1 hour.';
    }

    if (Object.keys(nextFields).length > 0) {
      setFields(nextFields);
      return;
    }

    setFields({});
    setDialogError('');
    setSaving(true);
    try {
      const payload = {
        email: form.email.trim(),
        expiresInHours: Number(form.expiresInHours),
      };

      let data;
      if (dialog?.mode === 'admin') {
        data = await registrationService.createAdminInvitation(payload);
      } else {
        data = await registrationService.createInvitation({
          ...payload,
          role: form.role,
          ...(needsCompany ? { companyId: Number(form.companyId) } : {}),
        });
      }

      setResult(data);
      setNotice(
        data.emailSent
          ? `Invitation emailed to ${form.email.trim()}.`
          : `Invitation issued to ${form.email.trim()}. Share the link manually.`,
      );
      await load();
    } catch (requestError) {
      setDialogError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    const link = buildInviteLink(result);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
      setNotice('Copy is blocked by your browser. Select the link and copy it manually.');
    }
  }

  async function revoke(invitation) {
    const confirmed = window.confirm(
      `Revoke the invitation for ${invitation.invitedEmail}? The link will stop working immediately.`,
    );
    if (!confirmed) return;

    setNotice('');
    try {
      await registrationService.revokeInvitation(invitation.id);
      setNotice(`Invitation for ${invitation.invitedEmail} was revoked.`);
      await load();
    } catch (requestError) {
      setNotice(requestError.message);
    }
  }

  const columns = [
    {
      key: 'invitedEmail',
      label: 'Invitee',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-56 truncate font-semibold text-primary-900">{row.invitedEmail}</p>
          <p className="mt-0.5 text-xs text-primary-400">{row.roleLabel || row.role || 'â€”'}</p>
        </div>
      ),
    },
    {
      key: 'companyName',
      label: 'Company',
      render: (row) => (
        <span className="block max-w-48 truncate">{row.companyName || 'Platform-wide'}</span>
      ),
    },
    {
      key: 'invitedByName',
      label: 'Invited by',
      render: (row) => row.invitedByName || 'â€”',
    },
    {
      key: 'expiresAt',
      label: 'Expires',
      render: (row) => formatDateTime(row.expiresAt),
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
          <button
            type="button"
            onClick={() => revoke(row)}
            className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
          >
            Revoke
          </button>
        ) : (
          <span className="text-primary-300">â€”</span>
        ),
    },
  ];

  const canInvite = isAdmin || isOwner || isManager;
  const inviteLink = buildInviteLink(result);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
            Invitations
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-primary-500">
            Invite staff into the correct role and company. Invitation links are single-use and
            expire automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          {isSuperAdmin && (
            <Button variant="outline" size="sm" onClick={() => openInvite('admin')}>
              <UserPlus className="h-4 w-4" /> Invite administrator
            </Button>
          )}
          {canInvite && (
            <Button size="sm" onClick={() => openInvite('invite')}>
              <UserPlus className="h-4 w-4" /> New invitation
            </Button>
          )}
        </div>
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
            {pagination.total ?? items.length} invitation
            {(pagination.total ?? items.length) === 1 ? '' : 's'}
          </span>
        </div>

        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          emptyTitle="No invitations yet"
          emptyMessage={
            status
              ? 'Try a different status filter.'
              : 'Invite staff or administrators to create their accounts.'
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
        title={
          result
            ? 'Invitation created'
            : dialog?.mode === 'admin'
              ? 'Invite administrator'
              : 'New invitation'
        }
        description={
          result
            ? 'Share this single-use link with the invitee.'
            : dialog?.mode === 'admin'
              ? 'Only the Super Administrator can provision platform administrators.'
              : 'Send a role-specific invitation to a new staff member.'
        }
        footer={
          result ? (
            <Button variant="primary" className="w-full sm:w-auto" onClick={() => setDialog(null)}>
              Done
            </Button>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setDialog(null)} disabled={saving}>
                Cancel
              </Button>
              <Button variant="primary" onClick={submitInvite} disabled={saving}>
                {saving ? 'Creating...' : 'Create invitation'}
              </Button>
            </div>
          )
        }
      >
        {result ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
              <p className="text-sm font-bold text-emerald-900">
                {result.emailSent
                  ? `Invitation emailed to ${result.invitation?.invitedEmail || form.email}`
                  : `${result.invitation?.invitedEmail || form.email} can now register`}
              </p>
              <p className="mt-1 text-xs leading-5 text-emerald-800">
                Role: {result.invitation?.roleLabel || result.invitation?.role || form.role}
                {result.invitation?.companyName
                  ? ` Â· Company: ${result.invitation.companyName}`
                  : ''}
                {' Â· '}Expires {formatDateTime(result.expiresAt)}.
              </p>
              <p className="mt-2 text-xs leading-5 text-emerald-800">
                {result.emailSent
                  ? 'The invitation email was sent automatically. Share the link below as a backup.'
                  : result.emailDelivery?.reason === 'EMAIL_NOT_CONFIGURED'
                    ? 'Email delivery is not configured yet. Share the invitation link manually.'
                    : 'The invitation email could not be sent. Share the invitation link manually.'}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-primary-900">
                Invitation link
              </label>
              <p className="break-all rounded-xl border border-primary-100 bg-surface-muted px-3.5 py-2.5 text-xs text-primary-600">
                {inviteLink}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={copyLink}>
                  <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy link'}
                </Button>
                <a
                  href={inviteLink}
                  className="text-xs font-semibold text-secondary-600 hover:underline"
                >
                  Open registration page
                </a>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-sm font-semibold text-primary-900">Raw token</p>
              <p className="break-all rounded-xl border border-primary-100 bg-white px-3.5 py-2.5 font-mono text-[11px] text-primary-500">
                {result.token}
              </p>
              <p className="mt-2 text-xs leading-5 text-primary-400">
                Keep this link private. It cannot be retrieved again after this dialog closes.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={submitInvite} noValidate className="space-y-4">
            {dialogError && <ErrorMessage title="Could not create invitation" message={dialogError} />}

            <Input
              label={dialog?.mode === 'admin' ? 'Administrator email' : 'Invitee email'}
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              required
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              error={fields.email}
            />

            {dialog?.mode !== 'admin' && (
              <Select
                label="Role"
                required
                placeholder="Choose a role"
                options={availableRoles}
                value={form.role}
                onChange={(event) => updateField('role', event.target.value)}
                error={fields.role}
              />
            )}

            {dialog?.mode === 'admin' && (
              <div className="rounded-xl border border-primary-100 bg-surface-muted px-3.5 py-2.5 text-sm text-primary-600">
                Role: <span className="font-semibold text-primary-900">Platform Administrator</span>
              </div>
            )}

            {needsCompany && (
              <Select
                label="Transport company"
                required
                placeholder={companiesLoading ? 'Loading companies...' : 'Choose a company'}
                options={companies.map((company) => ({
                  value: String(company.id),
                  label: company.name,
                }))}
                value={form.companyId}
                onChange={(event) => updateField('companyId', event.target.value)}
                error={fields.companyId}
                disabled={companiesLoading}
                hint={companiesError ? `Could not load companies: ${companiesError}` : undefined}
              />
            )}

            <Input
              label="Expires in (hours)"
              type="number"
              min="1"
              max="168"
              required
              value={form.expiresInHours}
              onChange={(event) => updateField('expiresInHours', event.target.value)}
              error={fields.expiresInHours}
              hint="Between 1 and 168 hours (7 days)."
            />

            {!isAdmin && (
              <p className="rounded-xl bg-surface-muted px-3.5 py-2.5 text-xs leading-5 text-primary-500">
                This invitation will be linked to {user?.company?.name || 'your company'} and the
                role permissions you are allowed to assign.
              </p>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
