import axios from 'axios';
import { demoAdapter } from './demoApi';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  adapter: (import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD ? demoAdapter : undefined,
});

// Attach token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle expired sessions (but never redirect on failed login/register)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url: string = error.config?.url || '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthCall) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  const err = error as {
    response?: { data?: { error?: { message?: string; details?: Array<{ message?: string }> } | string } };
    message?: string;
  };
  const apiError = err?.response?.data?.error;
  if (typeof apiError === 'string') return apiError;
  if (apiError?.message) {
    const detail = apiError.details?.[0]?.message;
    return detail ? `${apiError.message}: ${detail}` : apiError.message;
  }
  return err?.message || fallback;
}

export default api;
