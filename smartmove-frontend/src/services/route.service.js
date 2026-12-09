import api from './api';

export async function listRoutes(params = {}) {
  const res = await api.get('/routes', { params });
  const data = res?.data?.data;
  return Array.isArray(data) ? data : [];
}
export async function createRoute(payload) {
  const res = await api.post('/routes', payload);
  return res?.data?.data;
}
export async function updateRoute(id, payload) {
  const res = await api.patch(`/routes/${id}`, payload);
  return res?.data?.data;
}
export async function deleteRoute(id) {
  const res = await api.delete(`/routes/${id}`);
  return res?.data?.data;
}
export default { listRoutes, createRoute, updateRoute, deleteRoute };
