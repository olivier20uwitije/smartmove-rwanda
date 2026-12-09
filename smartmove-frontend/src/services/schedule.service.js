import api from './api';

export async function listSchedules(params = {}) {
  const res = await api.get('/schedules', { params });
  const data = res?.data?.data;
  return Array.isArray(data) ? data : [];
}
export async function createSchedule(payload) {
  const res = await api.post('/schedules', payload);
  return res?.data?.data;
}
export async function updateSchedule(id, payload) {
  const res = await api.patch(`/schedules/${id}`, payload);
  return res?.data?.data;
}
export default { listSchedules, createSchedule, updateSchedule };
