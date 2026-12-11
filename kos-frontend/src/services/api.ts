import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

const resolveBaseURL = () =>
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? `http://${window.location.hostname}:8000/api`
    : '/api');

const api = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 15000,
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

type QueueItem = {
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
};

let isRefreshing = false;
let failedQueue: QueueItem[] = [];

const processQueue = (error: unknown, token: string | null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error || !token) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  failedQueue = [];
};

const clearSessionAndRedirect = () => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  if (window.location.pathname !== '/') {
    window.location.href = '/';
  }
};

const isAuthEndpoint = (url?: string): boolean => {
  if (!url) return false;
  return (
    url.includes('/login/') ||
    url.includes('/token/refresh/') ||
    url.includes('/password-reset/')
  );
};

// Interceptor: Otomatis tempelkan JWT token di setiap request ke Django
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Silent refresh saat 401 dengan antrean request bersamaan
api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (!error.response || error.response.status !== 401) {
      return Promise.reject(error);
    }

    if (!originalRequest) {
      clearSessionAndRedirect();
      return Promise.reject(error);
    }

    if (originalRequest._retry || isAuthEndpoint(originalRequest.url)) {
      if (originalRequest.url?.includes('/token/refresh/')) {
        clearSessionAndRedirect();
      }
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) {
      clearSessionAndRedirect();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((newAccessToken) => {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      });
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      const refreshResponse = await axios.post<{
        access: string;
        refresh?: string;
      }>(
        `${api.defaults.baseURL}/token/refresh/`,
        { refresh: refreshToken },
        { timeout: 15000 }
      );

      const newAccessToken = refreshResponse.data.access;
      if (!newAccessToken) {
        throw new Error('Token akses baru tidak ditemukan pada respons refresh.');
      }

      localStorage.setItem('access_token', newAccessToken);
      if (refreshResponse.data.refresh) {
        localStorage.setItem('refresh_token', refreshResponse.data.refresh);
      }

      processQueue(null, newAccessToken);
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    } catch (refreshErr) {
      processQueue(refreshErr, null);
      clearSessionAndRedirect();
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;
