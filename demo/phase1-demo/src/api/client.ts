import axios, { AxiosError } from 'axios';
import { useAuthStore } from '@/store/auth';
import { ApiErrorObject } from './envelope';
import { Envelope } from '@/types/api';
import i18n from '@/i18n';
import { mockAdapter } from '@/mock/adapter';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// BẢN DEMO: không có backend — trả lời mọi request bằng dữ liệu mẫu (src/mock).
if (import.meta.env.VITE_MOCK === '1') apiClient.defaults.adapter = mockAdapter;

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // Send Accept-Language so the backend MessageSource resolves i18n messages.
  config.headers['Accept-Language'] = i18n.language || 'vi';
  return config;
});

let refreshing = false;
let refreshQueue: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = [];

apiClient.interceptors.response.use(
  (r) => r,
  async (err: AxiosError<Envelope<unknown>>) => {
    const original = err.config! as NonNullable<typeof err.config> & { _retry?: boolean };
    // Auth endpoints must NOT trigger a refresh-retry:
    //  - /auth/refresh: retrying would recurse.
    //  - /auth/login: a 401 here is a credentials failure; refresh-retrying it
    //    would (with no refresh cookie) clear auth + hard-redirect to /login,
    //    wiping the inline error LoginPage needs to display (Task 25).
    //  - /auth/change-password: a 401 here is a wrong old-password, not an
    //    expired session; let it propagate so the page can show the error.
    // For these, let the 401 reject and propagate to the calling component.
    const url = original.url ?? '';
    const isAuthCall =
      url.includes('/auth/refresh') ||
      url.includes('/auth/login') ||
      url.includes('/auth/change-password');
    if (err.response?.status === 401 && !isAuthCall && !original._retry) {
      original._retry = true;
      if (!refreshing) {
        refreshing = true;
        try {
          const resp = await apiClient.post<Envelope<{ accessToken: string }>>('/auth/refresh');
          const newToken = resp.data.data!.accessToken;
          useAuthStore.getState().setAccessToken(newToken);
          const queued = refreshQueue;
          refreshQueue = [];
          queued.forEach((entry) => entry.resolve(undefined));
          original.headers!.Authorization = `Bearer ${newToken}`;
          return apiClient(original);
        } catch (refreshErr) {
          // Reject every queued request so none hang waiting on a refresh that
          // never succeeded, then clear auth + redirect.
          const queued = refreshQueue;
          refreshQueue = [];
          queued.forEach((entry) => entry.reject(refreshErr));
          useAuthStore.getState().clear();
          window.location.href = '/login';
          throw err;
        } finally {
          refreshing = false;
        }
      } else {
        return new Promise((resolve, reject) => {
          refreshQueue.push({
            resolve: () => {
              original.headers!.Authorization = `Bearer ${useAuthStore.getState().accessToken}`;
              resolve(apiClient(original));
            },
            reject: (e) => reject(e),
          });
        });
      }
    }

    const data = err.response?.data;
    if (data?.error) {
      throw new ApiErrorObject(data.error.code, data.error.messageKey,
        data.error.message, data.error.details, err.response?.status);
    }
    throw err;
  },
);
