import api from './api';

export async function login({ identifier, password }) {
  const response = await api.post('/auth/login', { identifier, password });
  return response.data.data;
}

export async function register({ fullName, email, phone, password, acceptTerms = true }) {
  const response = await api.post('/auth/register', {
    fullName,
    email,
    phone,
    password,
    acceptTerms,
  });
  return response.data.data;
}

export async function registerPassenger(payload) {
  const response = await api.post('/auth/register/passenger', payload);
  return response.data.data;
}

export async function registerCompany(payload) {
  const response = await api.post('/auth/register/company', payload);
  return response.data.data;
}

export async function registerStaff(payload) {
  const response = await api.post('/auth/register/staff', payload);
  return response.data.data;
}

export async function registerAdmin(payload) {
  const response = await api.post('/auth/register/admin', payload);
  return response.data.data;
}

export async function verifyInvitation(token) {
  const response = await api.get('/auth/invitations/verify', { params: { token } });
  return response.data.data;
}

export async function forgotPassword({ identifier }) {
  const response = await api.post('/auth/forgot-password', { identifier });
  return response.data.data;
}

export async function resetPassword({ token, password, confirmPassword }) {
  const response = await api.post('/auth/reset-password', {
    token,
    password,
    confirmPassword,
  });
  return response.data.data;
}

export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data.data;
}

export async function logout() {
  const response = await api.post('/auth/logout');
  return response.data.data;
}

export async function changePassword({ currentPassword, newPassword }) {
  const response = await api.post('/auth/change-password', { currentPassword, newPassword });
  return response.data.data;
}

export default {
  login,
  register,
  registerPassenger,
  registerCompany,
  registerStaff,
  registerAdmin,
  verifyInvitation,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  logout,
  changePassword,
};
