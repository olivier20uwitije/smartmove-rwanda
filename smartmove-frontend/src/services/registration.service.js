import api from './api';

function asObject(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
function asArray(value) { return Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : []; }
function asListPayload(data) { return { ...asObject(data), items: asArray(data?.items ?? data), pagination: asObject(data?.pagination) }; }

export async function listCompanyApplications(params = {}) {
  const response = await api.get('/registration/company-applications', { params });
  return asListPayload(response?.data?.data);
}

export async function getMyCompanyApplication() {
  const response = await api.get('/registration/company-applications/me');
  return response?.data?.data ?? null;
}

export async function reviewCompanyApplication(id, { decision, notes }) {
  const response = await api.post(`/registration/company-applications/${id}/review`, {
    decision,
    notes,
  });
  return response?.data?.data;
}

export async function listInvitations(params = {}) {
  const response = await api.get('/registration/invitations', { params });
  return asListPayload(response?.data?.data);
}

export async function createInvitation(payload) {
  const response = await api.post('/registration/invitations', payload);
  return asObject(response?.data?.data);
}

export async function createAdminInvitation(payload) {
  const response = await api.post('/registration/admin-invitations', payload);
  return asObject(response?.data?.data);
}

export async function revokeInvitation(id) {
  const response = await api.post(`/registration/invitations/${id}/revoke`);
  return response?.data?.data;
}

export default {
  listCompanyApplications,
  getMyCompanyApplication,
  reviewCompanyApplication,
  listInvitations,
  createInvitation,
  createAdminInvitation,
  revokeInvitation,
};
