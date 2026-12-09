import api from './api';

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
function asArray(value) {
  return Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : [];
}

export async function listTrips(params = {}) {
  const response = await api.get('/availability/trips', { params });
  const data = asObject(response?.data?.data);
  return {
    ...data,
    trips: asArray(data.trips),
    summary: asObject(data.summary),
    filters: {
      origins: asArray(data.filters?.origins),
      destinations: asArray(data.filters?.destinations),
    },
  };
}

export default {
  listTrips,
};
