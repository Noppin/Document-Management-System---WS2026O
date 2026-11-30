function httpUrl(value: string, name: string): string {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error(`${name} must be an HTTP(S) URL without credentials, query or fragment.`);
  }
  return value.replace(/\/+$/, '');
}

export const config = {
  apiUrl: httpUrl(process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2/api', 'API URL'),
  keycloakUrl: httpUrl(process.env.EXPO_PUBLIC_KEYCLOAK_URL || 'http://10.0.2.2:8180', 'Keycloak URL'),
  realm: process.env.EXPO_PUBLIC_KEYCLOAK_REALM || 'dms',
  clientId: process.env.EXPO_PUBLIC_KEYCLOAK_CLIENT_ID || 'dms-mobile',
};

export const issuer = `${config.keycloakUrl}/realms/${encodeURIComponent(config.realm)}`;
