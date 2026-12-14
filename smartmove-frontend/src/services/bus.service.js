import api, { API_BASE_URL } from './api';

export function assetUrl(value) {
  if (!value) return null;

  const raw = String(value);

  if (/^(https?:)?\/\//i.test(raw)) {
    const isSecurePage =
      typeof window !== 'undefined' && window.location.protocol === 'https:';

    if (isSecurePage && raw.startsWith('http://')) {
      try {
        const target = new URL(raw);
        const isLocalHost = ['localhost', '127.0.0.1', '0.0.0.0'].includes(target.hostname);
        if (!isLocalHost) return `https://${raw.slice('http://'.length)}`;
      } catch {
        return raw;
      }
    }

    return raw.startsWith('//') ? `https:${raw}` : raw;
  }

  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

function buildFormData(values) {
  const formData = new FormData();

  for (const [key, value] of Object.entries(values)) {
    if (key === 'photo' || key === 'document') {
      if (value) formData.append(key, value);
      continue;
    }

    if (value === undefined || value === null || value === '') continue;
    formData.append(key, typeof value === 'boolean' ? String(value) : value);
  }

  return formData;
}

export async function getBus(busId) {
  const response = await api.get(`/buses/${busId}`);
  return response.data.data;
}

export async function createBus(values) {
  const response = await api.post('/buses', buildFormData(values));
  return response.data.data;
}

export async function updateBus(busId, values) {
  const response = await api.patch(`/buses/${busId}`, buildFormData(values));
  return response.data.data;
}

export async function updateBusStatus(busId, status) {
  const response = await api.patch(`/buses/${busId}/status`, { status });
  return response.data.data;
}

export async function verifyBus(busId, verificationStatus, notes = '') {
  const response = await api.patch(`/buses/${busId}/verification`, {
    verificationStatus,
    notes,
  });
  return response.data.data;
}

export default {
  assetUrl,
  getBus,
  createBus,
  updateBus,
  updateBusStatus,
  verifyBus,
};
