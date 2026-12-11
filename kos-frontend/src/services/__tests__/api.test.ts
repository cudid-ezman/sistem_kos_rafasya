import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import api from '../api';

const createStorageMock = () => {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
};

describe('Konfigurasi & Interceptor Axios API', () => {
  const storage = createStorageMock();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {
      location: { hostname: 'localhost', pathname: '/dashboard', href: '/dashboard' },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    api.defaults.adapter = undefined;
  });

  it('menyisipkan header Authorization Bearer jika access_token tersedia', async () => {
    localStorage.setItem('access_token', 'token-aktif-123');
    let capturedAuth = '';
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedAuth = String(config.headers?.Authorization || '');
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    await api.get('/me/');
    expect(capturedAuth).toBe('Bearer token-aktif-123');
  });

  it('tidak menambahkan header Authorization jika belum login', async () => {
    let capturedAuth: unknown = undefined;
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedAuth = config.headers?.Authorization;
      return {
        data: { ok: true },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    await api.get('/kontak-pengurus/');
    expect(capturedAuth).toBeUndefined();
  });

  it('membersihkan token dari localStorage saat server merespons 401 tanpa config retry', async () => {
    localStorage.setItem('access_token', 'expired-access');
    localStorage.setItem('refresh_token', 'expired-refresh');

    const handlers = (
      api.interceptors.response as unknown as {
        handlers: Array<{ rejected: (err: unknown) => Promise<unknown> }>;
      }
    ).handlers;
    await expect(handlers[0].rejected({ response: { status: 401 } })).rejects.toBeDefined();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });

  it('melakukan refresh satu kali untuk beberapa request 401 bersamaan dan mengulang semuanya', async () => {
    localStorage.setItem('access_token', 'expired-access-token');
    localStorage.setItem('refresh_token', 'valid-refresh-token');

    let refreshCallCount = 0;
    const postSpy = vi.spyOn(axios, 'post').mockImplementation(async (url) => {
      if (String(url).endsWith('/token/refresh/')) {
        refreshCallCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return { data: { access: 'fresh-access-token' } };
      }
      throw new Error(`Unexpected POST to ${url}`);
    });

    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const auth = String(config.headers?.Authorization || '');
      if (auth === 'Bearer fresh-access-token') {
        return {
          data: { ok: true, url: config.url },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      return Promise.reject({
        config,
        response: {
          status: 401,
          data: { detail: 'Token expired' },
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
        },
        isAxiosError: true,
      });
    };

    const [res1, res2, res3] = await Promise.all([
      api.get('/kamar/'),
      api.get('/tagihan/'),
      api.get('/keluhan/'),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('access_token')).toBe('fresh-access-token');
    expect(res1.data).toEqual({ ok: true, url: '/kamar/' });
    expect(res2.data).toEqual({ ok: true, url: '/tagihan/' });
    expect(res3.data).toEqual({ ok: true, url: '/keluhan/' });
  });

  it('membersihkan token dan redirect ke / ketika refresh token ikut kedaluwarsa', async () => {
    localStorage.setItem('access_token', 'expired-access-token');
    localStorage.setItem('refresh_token', 'expired-refresh-token');

    vi.spyOn(axios, 'post').mockRejectedValueOnce({
      response: { status: 401, data: { detail: 'Token is invalid or expired' } },
    });

    api.defaults.adapter = async (config: InternalAxiosRequestConfig) =>
      Promise.reject({
        config,
        response: {
          status: 401,
          data: { detail: 'Token expired' },
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
        },
        isAxiosError: true,
      });

    await expect(api.get('/me/')).rejects.toBeDefined();

    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
    expect(window.location.href).toBe('/');
  });
});
