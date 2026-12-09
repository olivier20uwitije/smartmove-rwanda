import api, { API_BASE_URL } from './api';

export function assetUrl(value) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;

  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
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
