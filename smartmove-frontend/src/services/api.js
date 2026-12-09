import axios from 'axios';
import { AUTH_UNAUTHORISED_EVENT, clearAuthSession, readAuthSession } from '../utils/authStorage';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const session = readAuthSession();
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }

  const companyId = session?.companyId || session?.user?.company?.id;
  if (companyId) {
    config.headers['X-Company-Id'] = String(companyId);
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const responseData = error.response?.data;
    const isNetworkError = !error.response;
    const message =
      responseData?.message ||
      responseData?.error ||
      (error.code === 'ECONNABORTED'
        ? 'The request timed out. Please try again.'
        : isNetworkError
          ? `Unable to reach the SmartMove API at ${API_BASE_URL}. Check that the backend server is running, then try again.`
          : error.message) ||
      'Unable to reach the SmartMove API.';

    const normalisedError = new Error(message);
    normalisedError.status = error.response?.status;
    normalisedError.details = responseData?.errors;
    normalisedError.isNetworkError = isNetworkError;

    if (normalisedError.status === 401) {
      clearAuthSession();
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORISED_EVENT));
    }

    return Promise.reject(normalisedError);
  },
);

export default api;
