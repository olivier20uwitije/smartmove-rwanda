import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, RefreshCw, Search } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import * as dashboardService from '../../services/dashboard.service';
import * as routeApi from '../../services/route.service';
import * as scheduleApi from '../../services/schedule.service';
import { getResourceConfig } from '../../utils/resourceConfig';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDuration,
  humanise,
} from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import Modal from '../../components/common/Modal';
import DataTable from '../../components/dashboard/DataTable';
import StatusBadge from '../../components/dashboard/StatusBadge';
import BusDialog from '../../components/fleet/BusDialog';
import '../../styles/pages/resource-page.css';

const SCHEDULE_STATUS = ['SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CANCELLED'];
const REFUND_STATUS = ['REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSED'];
const COMPLAINT_STATUS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const CANCELLABLE_BOOKING = ['PENDING', 'CONFIRMED'];
const CANCELLING_ROLES = [
  'PASSENGER',
  'BOOKING_AGENT',
  'COMPANY_MANAGER',
  'TRANSPORT_COMPANY_OWNER',
  'ADMIN',
  'SUPER_ADMIN',
];
const ACTION_RESOURCES = ['companies', 'users', 'buses', 'bookings', 'schedules', 'trips', 'refunds', 'complaints'];

function renderJson(value) {
  if (!value) return 'â€”';
  if (typeof value === 'string') return value;
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

export default function ResourcePage() {
  const { resource } = useParams();
  const { user, hasPermission } = useAuth();
  const config = getResourceConfig(resource);
  const requestId = useRef(0);

  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [dialogStatus, setDialogStatus] = useState('');
  const [dialogMessage, setDialogMessage] = useState('');
  const [dialogFields, setDialogFields] = useState({});
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [busDialog, setBusDialog] = useState(null);
  const [routeDialog, setRouteDialog] = useState(false);
  const [routeForm, setRouteForm] = useState({ originCity: '', destinationCity: '', distanceKm: '', estimatedDurationMinutes: '' });
  const [scheduleDialog, setScheduleDialog] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({ routeId: '', busId: '', driverId: '', departureTime: '', arrivalTime: '', basePrice: '', vipPrice: '' });
  const [scheduleChoices, setScheduleChoices] = useState({ routes: [], buses: [], drivers: [] });
  const [scheduleOptionsLoading, setScheduleOptionsLoading] = useState(false);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setSearchInput('');
    setSearch('');
    setStatus('');
    setPage(1);
    setNotice('');
    setBusDialog(null);
    setRouteDialog(false);
    setScheduleDialog(false);
    setFormError('');
  }, [resource]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError('');
    try {
      const result = await dashboardService.getResource(resource, {
        page,
        limit: 10,
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
      });
      if (requestId.current !== id) return;
      setRows(result.items || []);
      setPagination(result.pagination || { page, total: result.items?.length || 0, totalPages: 1 });
    } catch (requestError) {
      if (requestId.current !== id) return;
      setRows([]);
      setError(requestError.message);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [resource, page, search, status]);

  useEffect(() => {
    load();
  }, [load]);

  function openBusDialog(mode, bus) {
    setBusDialog({ mode, bus });
  }

  function handleBusSaved(_bus, message) {
    setNotice(message);
    load();
  }

  const canManageCompanyFleet =
    hasPermission('fleet.manage') &&
    ['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(user?.role?.key);

  const isCompanyManager = ['TRANSPORT_COMPANY_OWNER', 'COMPANY_MANAGER'].includes(user?.role?.key);

  function openRouteCreate() {
    setRouteForm({ originCity: '', destinationCity: '', distanceKm: '', estimatedDurationMinutes: '' });
    setFormError('');
    setRouteDialog(true);
  }

  async function submitRouteCreate() {
    const originCity = routeForm.originCity.trim();
    const destinationCity = routeForm.destinationCity.trim();
    if (!originCity || !destinationCity) {
      setFormError('Origin and destination are required.');
      return;
    }
    setFormSaving(true);
    setFormError('');
    try {
      await routeApi.createRoute({
        originCity,
        destinationCity,
        distanceKm: routeForm.distanceKm ? Number(routeForm.distanceKm) : 0,
        estimatedDurationMinutes: routeForm.estimatedDurationMinutes ? Number(routeForm.estimatedDurationMinutes) : 0,
      });
      setRouteDialog(false);
      setNotice('Route created successfully.');
      await load();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setFormSaving(false);
    }
  }

  async function openScheduleCreate() {
    setScheduleForm({ routeId: '', busId: '', driverId: '', departureTime: '', arrivalTime: '', basePrice: '', vipPrice: '' });
    setFormError('');
    setScheduleDialog(true);
    setScheduleOptionsLoading(true);
    try {
      const [routes, buses, users] = await Promise.all([
        routeApi.listRoutes({}),
        dashboardService.getResource('buses', { limit: 100 }),
        dashboardService.getResource('users', { limit: 200, role: 'DRIVER' }),
      ]);
      setScheduleChoices({
        routes: (routes || []).filter((route) => route.isActive !== false),
        buses: (buses.items || []).filter((bus) => bus.operationalStatus === 'ACTIVE'),
        drivers: users.items || [],
      });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setScheduleOptionsLoading(false);
    }
  }

  async function submitScheduleCreate() {
    const routeId = Number(scheduleForm.routeId);
    const busId = Number(scheduleForm.busId);
    const driverId = Number(scheduleForm.driverId);
    if (!routeId || !busId || !driverId) {
      setFormError('Route, vehicle and driver are required.');
      return;
    }
    if (!scheduleForm.departureTime || !scheduleForm.arrivalTime) {
      setFormError('Departure and arrival times are required.');
      return;
    }
    if (!scheduleForm.basePrice || Number(scheduleForm.basePrice) <= 0) {
      setFormError('Base fare must be greater than zero.');
      return;
    }
    setFormSaving(true);
    setFormError('');
    try {
      await scheduleApi.createSchedule({
        routeId,
        busId,
        driverId,
        departureTime: new Date(scheduleForm.departureTime).toISOString(),
        arrivalTime: new Date(scheduleForm.arrivalTime).toISOString(),
        basePrice: Number(scheduleForm.basePrice),
        vipPrice: scheduleForm.vipPrice ? Number(scheduleForm.vipPrice) : Number(scheduleForm.basePrice),
        status: 'SCHEDULED',
      });
      setScheduleDialog(false);
      setNotice('Trip scheduled successfully. It is now bookable by passengers.');
      await load();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setFormSaving(false);
    }
  }

  function getRowActions(row) {
    const actions = [];

    if (resource === 'buses' && canManageCompanyFleet) {
      actions.push({
        label: 'Manage',
        onClick: () => openBusDialog('edit', row),
      });
    }

    if (resource === 'buses' && hasPermission('fleet.verify')) {
      actions.push({
        label: row.verificationStatus === 'PENDING' ? 'Review' : 'Verification',
        tone: row.verificationStatus === 'PENDING' ? 'success' : undefined,
        onClick: () => openBusDialog('review', row),
      });
    }

    if (resource === 'companies' && hasPermission('companies.verify')) {
      actions.push({
        label: row.isVerified ? 'Unverify' : 'Verify',
        tone: row.isVerified ? 'danger' : 'success',
        title: row.isVerified ? 'Remove verification?' : 'Verify this company?',
        description: row.isVerified
          ? `${row.name} will no longer be marked as verified.`
          : `${row.name} will be approved as a verified transport operator.`,
        action: 'companies.verify',
        body: { companyId: row.id, verified: !row.isVerified },
        confirmLabel: row.isVerified ? 'Unverify' : 'Verify company',
      });
    }

    if (resource === 'users' && hasPermission('users.manage') && row.id !== user?.id) {
      actions.push({
        label: row.isActive ? 'Deactivate' : 'Activate',
        tone: row.isActive ? 'danger' : 'success',
        title: row.isActive ? 'Deactivate this account?' : 'Activate this account?',
        description: row.isActive
          ? `${row.fullName} will lose access and active sessions will be revoked.`
          : `${row.fullName} will be able to sign in again.`,
        action: 'users.toggle-active',
        body: { userId: row.id, isActive: !row.isActive },
        confirmLabel: row.isActive ? 'Deactivate' : 'Activate',
      });
    }

    if (
      resource === 'bookings' &&
      CANCELLABLE_BOOKING.includes(row.status) &&
      CANCELLING_ROLES.includes(user?.role?.key)
    ) {
      actions.push({
        label: 'Cancel',
        tone: 'danger',
        title: 'Cancel this booking?',
        description: `${row.bookingRef} will be cancelled and its tickets will no longer be valid.`,
        action: 'bookings.cancel',
        body: { bookingId: row.id },
        confirmLabel: 'Cancel booking',
      });
    }

    if (
      ['schedules', 'trips'].includes(resource) &&
      (hasPermission('schedules.manage') || hasPermission('trips.update'))
    ) {
      actions.push({
        label: 'Update status',
        title: 'Update trip status',
        description: `Set a new status for ${row.route}.`,
        action: 'trips.update',
        body: { scheduleId: row.id },
        select: { key: 'status', label: 'Trip status', value: row.status, options: SCHEDULE_STATUS },
        confirmLabel: 'Update trip',
      });
    }

    if (resource === 'refunds' && hasPermission('refunds.manage')) {
      actions.push({
        label: 'Process',
        title: 'Process refund',
        description: `Update refund ${row.transactionRef}.`,
        action: 'refunds.update',
        body: { refundId: row.id },
        select: { key: 'status', label: 'Refund status', value: row.status, options: REFUND_STATUS },
        confirmLabel: 'Update refund',
      });
    }

    if (resource === 'complaints' && hasPermission('complaints.manage')) {
      actions.push({
        label: 'Manage',
        title: 'Manage support request',
        description: row.subject,
        action: 'complaints.update',
        body: { complaintId: row.id },
        select: { key: 'status', label: 'Request status', value: row.status, options: COMPLAINT_STATUS },
        textarea: {
          key: 'message',
          label: 'Reply to passenger',
          placeholder: 'Type a response that will be visible to the passenger...',
        },
        confirmLabel: 'Save response',
      });
    }

    return actions;
  }

  function openAction(action) {
    setDialog(action);
    setDialogStatus(action.select?.value || action.select?.options?.[0] || '');
    setDialogMessage('');
    setDialogFields(
      Object.fromEntries((action.fields || []).map((field) => [field.key, field.value || ''])),
    );
    setDialogError('');
  }

  async function submitAction() {
    if (!dialog) return;
    const missing = (dialog.fields || []).find(
      (field) => field.required && !String(dialogFields[field.key] || '').trim(),
    );
    if (missing) {
      setDialogError(`${missing.label} is required.`);
      return;
    }

    setSaving(true);
    setDialogError('');
    try {
      const body = { ...dialog.body };
      if (dialog.select) body[dialog.select.key] = dialogStatus;
      if (dialog.textarea && dialogMessage.trim()) {
        body[dialog.textarea.key] = dialogMessage.trim();
      }
      for (const field of dialog.fields || []) {
        const value = String(dialogFields[field.key] || '').trim();
        if (value) body[field.key] = value;
      }
      await dashboardService.performAction(dialog.action, body);
      setNotice(`${dialog.confirmLabel} completed successfully.`);
      setDialog(null);
      await load();
    } catch (requestError) {
      setDialogError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  function renderCell(row, column) {
    const value = row[column.key];

    switch (column.type) {
      case 'primary':
        return (
          <div className="min-w-0">
            <p className="max-w-56 truncate font-semibold text-primary-900">{value ?? 'â€”'}</p>
            {column.subKey && (
              <p className="mt-0.5 max-w-56 truncate text-xs text-primary-400">
                {row[column.subKey] ?? 'â€”'}
              </p>
            )}
          </div>
        );
      case 'route':
        return `${row.origin || 'â€”'} â†’ ${row[column.destinationKey] || 'â€”'}`;
      case 'boolean':
        return (
          <StatusBadge
            status={value ? column.trueLabel : column.falseLabel}
            className={value ? '' : '!bg-slate-100 !text-slate-600 !ring-slate-200'}
          />
        );
      case 'badge':
        return <StatusBadge status={row[column.badgeKey]} />;
      case 'currency':
        return <span className="font-semibold text-primary-900">{formatCurrency(value)}</span>;
      case 'date':
        return formatDate(value);
      case 'datetime':
        return formatDateTime(value);
      case 'duration':
        return formatDuration(value);
      case 'distance':
        return value == null ? 'â€”' : `${value} km`;
      case 'count':
        return Array.isArray(value) ? value.length : value ?? 0;
      case 'seat':
        return row[column.seatTypeKey] ? `${value} (${humanise(row[column.seatTypeKey])})` : value || 'â€”';
      case 'json':
        return <span className="block max-w-64 truncate text-xs text-primary-400">{renderJson(value)}</span>;
      case 'number':
        return value ?? 'â€”';
      default:
        return humanise(value) || 'â€”';
    }
  }

  const showActions = ACTION_RESOURCES.includes(resource);
  const showNewComplaint = resource === 'complaints' && hasPermission('complaints.create');
  const columns = [
    ...config.columns.map((column) => ({
      ...column,
      render: (row) => renderCell(row, column),
    })),
    ...(showActions
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (row) => {
              const actions = getRowActions(row);
              if (actions.length === 0) return <span className="text-primary-300">â€”</span>;
              return (
                <div className="flex flex-wrap gap-1.5">
                  {actions.map((action) => (
                    <button
                      key={action.label}
                      type="button"
                      onClick={action.onClick || (() => openAction(action))}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        action.tone === 'danger'
                          ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : action.tone === 'success'
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-secondary-50 text-secondary-700 hover:bg-secondary-100'
                      }`}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              );
            },
          },
        ]
      : []),
  ];

  const from = pagination.total === 0 ? 0 : (pagination.page - 1) * (pagination.limit || 10) + 1;
  const to = Math.min(pagination.page * (pagination.limit || 10), pagination.total);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
            {config.title}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-primary-500">{config.description}</p>
        </div>
        <div className="flex items-center gap-2">
          {showNewComplaint && (
            <Button
              size="sm"
              onClick={() =>
                openAction({
                  title: 'Create support request',
                  description: 'Tell our team what you need help with.',
                  action: 'complaints.create',
                  fields: [
                    {
                      key: 'subject',
                      label: 'Subject',
                      placeholder: 'Brief summary of the issue',
                      required: true,
                    },
                    {
                      key: 'description',
                      label: 'Details',
                      placeholder: 'Share any relevant booking reference, trip or payment details...',
                      type: 'textarea',
                      required: true,
                    },
                  ],
                  confirmLabel: 'Submit request',
                })
              }
            >
              <Plus className="h-4 w-4" /> New request
            </Button>
          )}
          {resource === 'buses' && canManageCompanyFleet && (
            <Button size="sm" onClick={() => openBusDialog('create', null)}>
              <Plus className="h-4 w-4" /> Add New Bus
            </Button>
          )}
          {resource === 'routes' && isCompanyManager && hasPermission('routes.manage') && (
            <Button size="sm" onClick={openRouteCreate}>
              <Plus className="h-4 w-4" /> Add Route
            </Button>
          )}
          {resource === 'schedules' && isCompanyManager && hasPermission('schedules.manage') && (
            <Button size="sm" onClick={openScheduleCreate}>
              <Plus className="h-4 w-4" /> Schedule Trip
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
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
        {config.supportsSearch !== false && (
          <div className="flex flex-col gap-2 border-b border-primary-100 p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="flex-1 sm:max-w-md">
              <Input
                icon={Search}
                placeholder={config.searchPlaceholder}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                aria-label={config.searchPlaceholder}
              />
            </div>
            {config.filters?.length > 0 && (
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
                {config.filters.map((option) => (
                  <option key={option} value={option}>
                    {humanise(option)}
                  </option>
                ))}
              </select>
            )}
            <span className="text-xs font-medium text-primary-400 sm:ml-auto">
              {pagination.total ?? rows.length} record{(pagination.total ?? rows.length) === 1 ? '' : 's'}
            </span>
          </div>
        )}

        <DataTable
          columns={columns}
          rows={rows}
          loading={loading}
          emptyTitle={`No ${config.title.toLowerCase()} found`}
          emptyMessage={
            search || status
              ? 'Try changing your search or status filter.'
              : 'Records will appear here as they are created.'
          }
        />

        {(pagination.totalPages || 1) > 1 && (
          <div className="flex flex-col gap-2 border-t border-primary-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-primary-400">
              Showing {from}â€“{to} of {pagination.total}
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
              <span className="px-1 text-xs font-semibold text-primary-600">
                Page {pagination.page} of {pagination.totalPages}
              </span>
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
        title={dialog?.title}
        description={dialog?.description}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setDialog(null)} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant={dialog?.tone === 'danger' ? 'accent' : 'primary'}
              onClick={submitAction}
              disabled={saving}
            >
              {saving ? 'Saving...' : dialog?.confirmLabel}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {dialogError && <ErrorMessage title="Action failed" message={dialogError} />}
          {dialog?.select && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                {dialog.select.label}
              </span>
              <select
                value={dialogStatus}
                onChange={(event) => setDialogStatus(event.target.value)}
                className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
              >
                {dialog.select.options.map((option) => (
                  <option key={option} value={option}>
                    {humanise(option)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {dialog?.fields?.map((field) => (
            <label key={field.key} className="block">
              <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                {field.label}
                {field.required && <span className="ml-0.5 text-accent-500">*</span>}
              </span>
              {field.type === 'textarea' ? (
                <textarea
                  rows={5}
                  required={field.required}
                  value={dialogFields[field.key] || ''}
                  onChange={(event) =>
                    setDialogFields((values) => ({ ...values, [field.key]: event.target.value }))
                  }
                  placeholder={field.placeholder}
                  className="w-full rounded-xl border border-primary-200 bg-white px-3.5 py-2.5 text-sm text-primary-900 outline-none placeholder:text-primary-400 focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                />
              ) : (
                <Input
                  required={field.required}
                  value={dialogFields[field.key] || ''}
                  onChange={(event) =>
                    setDialogFields((values) => ({ ...values, [field.key]: event.target.value }))
                  }
                  placeholder={field.placeholder}
                />
              )}
            </label>
          ))}
          {dialog?.textarea && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-primary-900">
                {dialog.textarea.label}
              </span>
              <textarea
                rows={4}
                value={dialogMessage}
                onChange={(event) => setDialogMessage(event.target.value)}
                placeholder={dialog.textarea.placeholder}
                className="w-full rounded-xl border border-primary-200 bg-white px-3.5 py-2.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
              />
            </label>
          )}
          {!dialog?.select && !dialog?.textarea && !dialog?.fields?.length && (
            <p className="rounded-xl bg-surface-muted px-4 py-3 text-sm leading-6 text-primary-600">
              This action will take effect immediately.
            </p>
          )}
        </div>
      </Modal>

      <BusDialog
        open={Boolean(busDialog)}
        mode={busDialog?.mode || 'create'}
        bus={busDialog?.bus || null}
        onClose={() => setBusDialog(null)}
        onSaved={handleBusSaved}
      />

      <Modal
        open={routeDialog}
        onClose={() => setRouteDialog(false)}
        title="Add route"
        description="Create a route for your company. Passengers can be scheduled on it immediately."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setRouteDialog(false)} disabled={formSaving}>
              Cancel
            </Button>
            <Button onClick={submitRouteCreate} disabled={formSaving}>
              {formSaving ? 'Saving...' : 'Create route'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <ErrorMessage title="Could not create route" message={formError} />}
          <Input
            label="Origin city"
            required
            placeholder="e.g. Kigali"
            value={routeForm.originCity}
            onChange={(event) => setRouteForm((values) => ({ ...values, originCity: event.target.value }))}
          />
          <Input
            label="Destination city"
            required
            placeholder="e.g. Huye"
            value={routeForm.destinationCity}
            onChange={(event) => setRouteForm((values) => ({ ...values, destinationCity: event.target.value }))}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Distance (km)"
              type="number"
              min="0"
              placeholder="e.g. 135"
              value={routeForm.distanceKm}
              onChange={(event) => setRouteForm((values) => ({ ...values, distanceKm: event.target.value }))}
            />
            <Input
              label="Duration (minutes)"
              type="number"
              min="0"
              placeholder="e.g. 150"
              value={routeForm.estimatedDurationMinutes}
              onChange={(event) => setRouteForm((values) => ({ ...values, estimatedDurationMinutes: event.target.value }))}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={scheduleDialog}
        onClose={() => setScheduleDialog(false)}
        title="Schedule trip"
        description="Assign an existing route, active vehicle and driver to publish a bookable trip."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setScheduleDialog(false)} disabled={formSaving}>
              Cancel
            </Button>
            <Button onClick={submitScheduleCreate} disabled={formSaving || scheduleOptionsLoading}>
              {formSaving ? 'Scheduling...' : 'Publish trip'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && <ErrorMessage title="Could not schedule trip" message={formError} />}
          {scheduleOptionsLoading ? (
            <p className="text-sm text-primary-500">Loading routes, vehicles and drivers...</p>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">Route <span className="text-accent-500">*</span></span>
                <select
                  value={scheduleForm.routeId}
                  onChange={(event) => setScheduleForm((values) => ({ ...values, routeId: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                >
                  <option value="">Select a route</option>
                  {scheduleChoices.routes.map((route) => (
                    <option key={route.id} value={route.id}>{route.originCity} → {route.destinationCity}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">Vehicle <span className="text-accent-500">*</span></span>
                <select
                  value={scheduleForm.busId}
                  onChange={(event) => setScheduleForm((values) => ({ ...values, busId: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                >
                  <option value="">Select an active vehicle</option>
                  {scheduleChoices.buses.map((bus) => (
                    <option key={bus.id} value={bus.id}>{bus.plateNumber} • {bus.model} • {bus.capacity} seats</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-primary-900">Driver <span className="text-accent-500">*</span></span>
                <select
                  value={scheduleForm.driverId}
                  onChange={(event) => setScheduleForm((values) => ({ ...values, driverId: event.target.value }))}
                  className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                >
                  <option value="">Select a driver</option>
                  {scheduleChoices.drivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>{driver.fullName}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-primary-900">Departure <span className="text-accent-500">*</span></span>
                  <input
                    type="datetime-local"
                    value={scheduleForm.departureTime}
                    onChange={(event) => setScheduleForm((values) => ({ ...values, departureTime: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-semibold text-primary-900">Arrival <span className="text-accent-500">*</span></span>
                  <input
                    type="datetime-local"
                    value={scheduleForm.arrivalTime}
                    onChange={(event) => setScheduleForm((values) => ({ ...values, arrivalTime: event.target.value }))}
                    className="h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm text-primary-900 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Base fare (RWF)"
                  required
                  type="number"
                  min="1"
                  placeholder="e.g. 2500"
                  value={scheduleForm.basePrice}
                  onChange={(event) => setScheduleForm((values) => ({ ...values, basePrice: event.target.value }))}
                />
                <Input
                  label="VIP fare (RWF)"
                  type="number"
                  min="1"
                  placeholder="Defaults to base fare"
                  value={scheduleForm.vipPrice}
                  onChange={(event) => setScheduleForm((values) => ({ ...values, vipPrice: event.target.value }))}
                />
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
