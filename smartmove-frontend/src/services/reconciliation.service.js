import api from './api';

function asObject(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
function asArray(value) { return Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : []; }

function normalize(data) {
  const d = asObject(data);
  return {
    ...d,
    summary: { ...asObject(d.summary), webhooks: asObject(d.summary?.webhooks) },
    exceptions: asArray(d.exceptions),
    byMethod: asArray(d.byMethod),
    byCompany: asArray(d.byCompany),
    recentWebhooks: asArray(d.recentWebhooks),
    filters: { severities: asArray(d.filters?.severities), types: asArray(d.filters?.types) },
  };
}

export async function getReconciliation(params = {}) {
  const response = await api.get('/reconciliation', { params });
  return normalize(response?.data?.data);
}

export async function runReconciliation(params = {}) {
  const response = await api.post('/reconciliation/run', null, { params });
  return normalize(response?.data?.data);
}

export default {
  getReconciliation,
  runReconciliation,
};
