import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('EXPO_PUBLIC_API_URL', '');
  vi.stubEnv('EXPO_PUBLIC_KEYCLOAK_URL', '');
  vi.stubEnv('EXPO_PUBLIC_KEYCLOAK_REALM', '');
  vi.stubEnv('EXPO_PUBLIC_KEYCLOAK_CLIENT_ID', '');
});
afterEach(() => vi.unstubAllEnvs());

describe('mobile environment configuration', () => {
  it('defaults to Android emulator addresses and the dedicated public client', async () => {
    const { config, issuer } = await import('./config');
    expect(config.apiUrl).toBe('http://10.0.2.2/api');
    expect(config.clientId).toBe('dms-mobile');
    expect(issuer).toBe('http://10.0.2.2:8180/realms/dms');
  });
  it('supports a configured LAN server without duplicate slashes', async () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://192.168.1.50/api/');
    vi.stubEnv('EXPO_PUBLIC_KEYCLOAK_URL', 'http://192.168.1.50:8180/');
    const { config, issuer } = await import('./config');
    expect(config.apiUrl).toBe('http://192.168.1.50/api');
    expect(issuer).toBe('http://192.168.1.50:8180/realms/dms');
  });
  it.each(['file:///server/api', 'http://user:password@server/api', 'http://server/api?token=secret']) (
    'rejects unsafe server configuration: %s', async (url) => {
      vi.stubEnv('EXPO_PUBLIC_API_URL', url);
      await expect(import('./config')).rejects.toThrow('HTTP(S) URL without credentials');
    },
  );
});
