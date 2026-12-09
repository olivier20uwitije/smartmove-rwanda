import api from './api';

function normalizeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function unwrap(response) {
  return normalizeObject(response?.data?.data) || response?.data?.data;
}

export const initiatePayment = async (payload, { idempotencyKey } = {}) => {
  const response = await api.post('/payments/initiate', payload, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
  return unwrap(response);
};

export const confirmCashPayment = async (payload) => {
  const response = await api.post('/payments/cash/confirm', payload);
  return unwrap(response);
};

export const getPaymentStatus = async (paymentId) => {
  const response = await api.get(`/payments/${paymentId}`);
  return unwrap(response);
};

export const getBookingPaymentMethods = async (bookingId) => {
  const response = await api.get(`/payments/bookings/${bookingId}/methods`);
  return unwrap(response);
};

export const requestPaymentOtp = async (paymentId) => {
  const response = await api.post('/otp/request', {
    purpose: 'PAYMENT_CONFIRMATION',
    paymentId,
  });
  return unwrap(response);
};

export const verifyPaymentOtp = async (paymentId, code) => {
  const response = await api.post(`/payments/${paymentId}/verify-otp`, { code });
  return unwrap(response);
};

export const listCompanyPaymentSettings = async (params) => {
  const response = await api.get('/company-payment-settings', { params });
  return unwrap(response);
};

export const getCompanyPaymentSetting = async (provider, params) => {
  const response = await api.get(`/company-payment-settings/${provider}`, { params });
  return unwrap(response);
};

export const saveCompanyPaymentSetting = async (payload) => {
  const response = await api.put('/company-payment-settings', payload);
  return unwrap(response);
};

export const setCompanyPaymentSettingEnabled = async (payload) => {
  const response = await api.patch('/company-payment-settings/enabled', payload);
  return unwrap(response);
};

export const revokeCompanyPaymentSetting = async (payload) => {
  const response = await api.post('/company-payment-settings/revoke', payload);
  return unwrap(response);
};

export const testCompanyPaymentSetting = async (payload) => {
  const response = await api.post('/company-payment-settings/test', payload);
  return unwrap(response);
};

export default {
  initiatePayment,
  confirmCashPayment,
  getPaymentStatus,
  getBookingPaymentMethods,
  requestPaymentOtp,
  verifyPaymentOtp,
  listCompanyPaymentSettings,
  getCompanyPaymentSetting,
  saveCompanyPaymentSetting,
  setCompanyPaymentSettingEnabled,
  revokeCompanyPaymentSetting,
  testCompanyPaymentSetting,
};
