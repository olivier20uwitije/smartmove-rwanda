import api from './api';

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.rows)) return value.rows;
  return [];
}

export async function getSummary() {
  const response = await api.get('/dashboard/summary');
  const data = asObject(response?.data?.data);
  const notifications = asObject(data.notifications);
  return {
    ...data,
    stats: asArray(data.stats),
    charts: asArray(data.charts),
    recentActivities: asArray(data.recentActivities),
    quickActions: asArray(data.quickActions),
    notifications: {
      ...notifications,
      unreadCount: Number(notifications.unreadCount || 0),
      items: asArray(notifications.items),
    },
  };
}

export async function getResource(resource, params = {}) {
  const response = await api.get(`/dashboard/resources/${resource}`, { params });
  const data = response?.data?.data;
  const obj = asObject(data);
  return {
    ...obj,
    items: asArray(data?.items ?? data),
    pagination: asObject(data?.pagination || obj.pagination),
  };
}

export async function performAction(action, body = {}) {
  const response = await api.post(`/dashboard/actions/${action}`, body);
  return response?.data?.data;
}

export async function getHealth() {
  const response = await api.get('/dashboard/health');
  return response?.data?.data ?? null;
}

export default {
  getSummary,
  getResource,
  performAction,
  getHealth,
};
