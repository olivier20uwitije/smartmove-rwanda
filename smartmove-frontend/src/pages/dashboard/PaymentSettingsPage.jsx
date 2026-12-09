import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import * as paymentService from '../../services/payment.service';
import * as dashboardService from '../../services/dashboard.service';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import Badge from '../../components/common/Badge';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { formatDateTime } from '../../utils/format';
import '../../styles/pages/payment-settings-page.css';

const ENVIRONMENTS = ['SANDBOX', 'PRODUCTION'];
const GLOBAL_ROLES = ['SUPER_ADMIN', 'ADMIN'];
const SECRET_FIELDS = new Set([
  'subscriptionKey',
  'apiKey',
  'clientSecret',
  'webhookSecret',
]);

const STATUS_VARIANTS = {
  ACTIVE: 'success',
  PENDING: 'sample',
  DISABLED: 'neutral',
  ERROR: 'accent',
};

function environmentLabel(environment) {
  return environment === 'PRODUCTION' ? 'Live' : 'Sandbox';
}

function emptyCredentials(fields) {
  return fields.reduce((accumulator, field) => ({ ...accumulator, [field]: '' }), {});
}

export default function PaymentSettingsPage() {
  const { user, hasPermission, hasRole } = useAuth();
  const isGlobal = hasRole(GLOBAL_ROLES);
  const canManage = hasPermission('payments.manage_company') || hasPermission('company.manage');
  const ownCompanyId = user?.company?.id || user?.companies?.[0]?.id || null;

  const [companies, setCompanies] = useState([]);
  const [companyId, setCompanyId] = useState(isGlobal ? null : ownCompanyId);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState({ displayName: '', enabled: true, rotate: false, credentials: {} });

  useEffect(() => {
    if (!isGlobal) return;
    let active = true;
    dashboardService
      .getResource('companies', { page: 1, limit: 100 })
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result?.items) ? result.items : [];
        setCompanies(items);
        if (!companyId && items.length > 0) setCompanyId(items[0].id);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isGlobal, companyId]);

  const load = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await paymentService.listCompanyPaymentSettings(
        isGlobal ? { companyId } : {},
      );
      setData(result);
    } catch (requestError) {
      setError(requestError.message || 'Could not load payment settings');
    } finally {
      setLoading(false);
    }
  }, [companyId, isGlobal]);

  useEffect(() => {
    load();
  }, [load]);

  const providers = useMemo(() => data?.providers || [], [data]);
  const settingsByKey = useMemo(() => {
    const map = new Map();
    for (const setting of data?.settings || []) {
      map.set(`${setting.provider}:${setting.environment}`, setting);
    }
    return map;
  }, [data]);

  function openEditor(provider, environment) {
    const existing = settingsByKey.get(`${provider.key}:${environment}`);
    const credentials = emptyCredentials(provider.credentialFields);
    setEditor({ provider, environment, existing });
    setForm({
      displayName: existing?.displayName || '',
      enabled: existing ? existing.enabled : true,
      rotate: !existing,
      credentials,
    });
    setNotice('');
    setError('');
  }

  function updateCredential(field, value) {
    setForm((current) => ({
      ...current,
      credentials: { ...current.credentials, [field]: value },
    }));
  }

  async function save(event) {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const credentials = Object.fromEntries(
        Object.entries(form.credentials).filter(([, value]) => String(value || '').trim() !== ''),
      );
      await paymentService.saveCompanyPaymentSetting({
        companyId: isGlobal ? companyId : undefined,
        provider: editor.provider.key,
        environment: editor.environment,
        displayName: form.displayName || null,
        enabled: form.enabled,
        rotate: form.rotate,
        credentials,
      });
      setNotice(`${editor.provider.label} ${environmentLabel(editor.environment)} settings saved.`);
      setEditor(null);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Could not save payment settings');
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(provider, environment, existing) {
    setError('');
    setNotice('');
    try {
      await paymentService.setCompanyPaymentSettingEnabled({
        companyId: isGlobal ? companyId : undefined,
        provider: provider.key,
        environment,
        enabled: !existing?.enabled,
      });
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Could not update payment settings');
    }
  }

  async function testConnection(provider, environment) {
    setTesting(true);
    setError('');
    setNotice('');
    try {
      const result = await paymentService.testCompanyPaymentSetting({
        companyId: isGlobal ? companyId : undefined,
        provider: provider.key,
        environment,
      });
      setNotice(
        result?.ok
          ? `${provider.label}: ${result.message || 'Connection test passed.'}`
          : `${provider.label}: ${result?.message || result?.reason || 'Connection test failed.'}`,
      );
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Could not test the provider connection');
    } finally {
      setTesting(false);
    }
  }

  async function revoke(provider, environment) {
    if (!window.confirm(`Revoke the ${provider.label} credentials for ${environmentLabel(environment)}? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      await paymentService.revokeCompanyPaymentSetting({
        companyId: isGlobal ? companyId : undefined,
        provider: provider.key,
        environment,
      });
      setNotice(`${provider.label} credentials revoked.`);
      await load();
    } catch (requestError) {
      setError(requestError.message || 'Could not revoke credentials');
    }
  }

  if (isGlobal && !companyId) {
    return (
      <div className="rounded-2xl border border-primary-100 bg-white p-6 shadow-card">
        <h1 className="font-display text-xl font-bold text-primary-900">Payment settings</h1>
        <p className="mt-1 text-sm text-primary-500">Select a transport company to configure payment providers.</p>
        <select
          value={companyId || ''}
          onChange={(event) => setCompanyId(Number(event.target.value) || null)}
          className="mt-4 h-11 w-full max-w-sm rounded-xl border border-primary-200 bg-white px-3 text-sm"
        >
          <option value="">Select company</option>
          {companies.map((company) => (
            <option key={company.id} value={company.id}>{company.name}</option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-secondary-600">Company billing</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-primary-900">Payment settings</h1>
            <p className="mt-1 max-w-2xl text-sm text-primary-500">
              Configure MTN MoMo, Airtel Money, Bank of Kigali and card credentials per company. Credentials are encrypted and never returned to the browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {data?.sandboxMode && <Badge variant="sample">Sandbox mode</Badge>}
            {isGlobal && (
              <select
                value={companyId || ''}
                onChange={(event) => setCompanyId(Number(event.target.value) || null)}
                className="h-10 rounded-xl border border-primary-200 bg-white px-3 text-sm"
              >
                <option value="">Select company</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))}
              </select>
            )}
            <Button variant="outline" onClick={load} disabled={loading}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
          </div>
        </div>
        {!canManage && (
          <p className="mt-3 rounded-lg bg-primary-50 px-3 py-2 text-xs text-primary-600">
            You have read-only access to payment settings. Contact a company owner or manager to change provider credentials.
          </p>
        )}
      </div>

      {error && <ErrorMessage message={error} onRetry={load} />}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading payment providers..." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {providers.map((provider) => (
            <div key={provider.key} className="rounded-2xl border border-primary-100 bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="rounded-xl bg-primary-50 p-2 text-primary-700"><CreditCard className="h-5 w-5" /></span>
                  <div>
                    <h2 className="font-display text-lg font-bold text-primary-900">{provider.label}</h2>
                    <p className="text-xs text-primary-500">
                      {provider.methods.join(', ')}
                      {provider.requiresPhone ? ' Â· requires phone' : ''}
                      {provider.requiresOtp ? ' Â· verification code' : ''}
                    </p>
                  </div>
                </div>
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
              </div>

              <div className="mt-4 space-y-3">
                {ENVIRONMENTS.map((environment) => {
                  const existing = settingsByKey.get(`${provider.key}:${environment}`);
                  return (
                    <div key={environment} className="rounded-xl border border-primary-100 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-primary-900">{environmentLabel(environment)}</span>
                          <Badge variant={STATUS_VARIANTS[existing?.status] || 'neutral'}>
                            {existing?.status || 'NOT CONFIGURED'}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {canManage && (
                            <Button size="sm" variant="outline" onClick={() => openEditor(provider, environment)}>
                              {existing ? 'Update' : 'Configure'}
                            </Button>
                          )}
                          {canManage && existing && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => toggleEnabled(provider, environment, existing)}>
                                {existing.enabled ? 'Disable' : 'Enable'}
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => testConnection(provider, environment)} disabled={testing}>
                                Test
                              </Button>
                              {existing.hasCredentials && (
                                <Button size="sm" variant="ghost" onClick={() => revoke(provider, environment)}>
                                  <Trash2 className="h-4 w-4" /> Revoke
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                      {existing ? (
                        <div className="mt-2 space-y-1 text-xs text-primary-500">
                          <p>Configured fields: {existing.configuredFields.length > 0 ? existing.configuredFields.join(', ') : 'none'}</p>
                          {Object.entries(existing.masked || {}).map(([key, value]) => (
                            <p key={key}>{key}: <span className="font-mono">{value}</span></p>
                          ))}
                          {existing.lastVerifiedAt && <p>Last verified: {formatDateTime(existing.lastVerifiedAt)}</p>}
                          {existing.lastError && <p className="text-amber-700">{existing.lastError}</p>}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-primary-500">No credentials saved for this environment.</p>
                      )}
                    </div>
                  );
                })}
              </div>

              {editor?.provider.key === provider.key && (
                <form onSubmit={save} className="mt-4 rounded-xl border border-secondary-200 bg-secondary-50/40 p-4">
                  <h3 className="text-sm font-bold text-primary-900">
                    {editor.existing ? 'Update' : 'Configure'} {environmentLabel(editor.environment)} credentials
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Display name"
                      value={form.displayName}
                      onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))}
                      placeholder={provider.label}
                    />
                    {provider.credentialFields.map((field) => (
                      <Input
                        key={field}
                        label={field}
                        type={SECRET_FIELDS.has(field) ? 'password' : 'text'}
                        value={form.credentials[field] || ''}
                        onChange={(event) => updateCredential(field, event.target.value)}
                        placeholder={editor.existing?.configuredFields?.includes(field) ? 'Leave blank to keep current value' : ''}
                        autoComplete="off"
                      />
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-primary-700">
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={form.enabled} onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))} />
                      Enabled
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input type="checkbox" checked={form.rotate} onChange={(event) => setForm((current) => ({ ...current, rotate: event.target.checked }))} />
                      Replace all stored credentials
                    </label>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save settings'}</Button>
                    <Button type="button" variant="outline" onClick={() => setEditor(null)}>Cancel</Button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
