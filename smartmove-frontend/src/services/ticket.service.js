import api from './api';

function normalizeList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.tickets)) return value.tickets;
  if (Array.isArray(value?.rows)) return value.rows;
  return [];
}

function normalizeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

export const getMyTickets = async () => {
  const response = await api.get('/tickets/my');
  return normalizeList(response?.data?.data);
};

export const getTicket = async (id) => {
  const response = await api.get(`/tickets/${id}`);
  return normalizeObject(response?.data?.data);
};

export const scanTicket = async (payload) => {
  const response = await api.post('/tickets/scan', payload);
  return normalizeObject(response?.data?.data) || response?.data?.data;
};

export const getTripManifest = async (scheduleId) => {
  const response = await api.get(`/tickets/manifest/${scheduleId}`);
  const data = response?.data?.data;
  return {
    schedule: normalizeObject(data?.schedule),
    stats: normalizeObject(data?.stats) || {
      totalConfirmedPassengers: 0,
      totalBoarded: 0,
      notYetBoarded: 0,
      cancelledBookings: 0,
    },
    items: normalizeList(data?.items),
  };
};

export default { getMyTickets, getTicket, scanTicket, getTripManifest };
