import api from './api';

function normalizeList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.bookings)) return value.bookings;
  if (Array.isArray(value?.rows)) return value.rows;
  return [];
}

function normalizeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

export const createBooking = async (payload) => {
  const response = await api.post('/bookings', payload);
  return normalizeObject(response?.data?.data) || response?.data?.data;
};

export const listMyBookings = async (params) => {
  const response = await api.get('/bookings/my', { params });
  return normalizeList(response?.data?.data);
};

export const getBooking = async (id) => {
  const response = await api.get(`/bookings/${id}`);
  return normalizeObject(response?.data?.data);
};

export const cancelBooking = async (id, payload = {}) => {
  const response = await api.post(`/bookings/${id}/cancel`, payload);
  return normalizeObject(response?.data?.data) || response?.data?.data;
};

export const getScheduleSeats = async (scheduleId) => {
  const response = await api.get(`/bookings/schedules/${scheduleId}/seats`);
  const data = response?.data?.data;
  return {
    schedule: normalizeObject(data?.schedule),
    seats: normalizeList(data?.seats),
  };
};

export const createSeatHold = async (payload) => {
  const response = await api.post('/bookings/seat-holds', payload);
  return normalizeObject(response?.data?.data) || response?.data?.data;
};

export const releaseSeatHold = async (payload) => {
  const response = await api.post('/bookings/seat-holds/release', payload);
  return normalizeObject(response?.data?.data) || response?.data?.data;
};

export default { createBooking, listMyBookings, getBooking, cancelBooking, getScheduleSeats, createSeatHold, releaseSeatHold };
