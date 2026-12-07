import { beforeEach, describe, expect, it } from 'vitest';
import api from '../api';

describe('Konfigurasi & Interceptor Axios API', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = v; },
        removeItem: (k: string) => { delete store[k]; },
      },
      configurable: true,
    });
  });

  it('menyisipkan header Authorization Bearer jika access_token tersedia', async () => {
    localStorage.setItem('access_token', 'jwt-token-rahasia');
    const handlers = (api.interceptors.request as unknown as { handlers: Array<{ fulfilled: (cfg: Record<string, unknown>) => Record<string, unknown> }> }).handlers;
    const config = await handlers[0].fulfilled({ headers: {} });
    expect((config.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token-rahasia');
  });

  it('tidak menambahkan header Authorization jika belum login', async () => {
    const handlers = (api.interceptors.request as unknown as { handlers: Array<{ fulfilled: (cfg: Record<string, unknown>) => Record<string, unknown> }> }).handlers;
    const config = await handlers[0].fulfilled({ headers: {} });
    expect((config.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('membersihkan token dari localStorage saat server merespons 401 Unauthorized', async () => {
    localStorage.setItem('access_token', 'expired-access');
    localStorage.setItem('refresh_token', 'expired-refresh');
    Object.defineProperty(globalThis, 'window', {
      value: { location: { pathname: '/', href: '/' } },
      configurable: true,
    });
    const handlers = (api.interceptors.response as unknown as { handlers: Array<{ rejected: (err: unknown) => Promise<never> }> }).handlers;
    await expect(handlers[0].rejected({ response: { status: 401 } })).rejects.toBeDefined();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });
});
