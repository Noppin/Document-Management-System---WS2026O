import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const realmPath = fileURLToPath(new URL('../../../keycloak/realm-export.json', import.meta.url).href);
const realm = JSON.parse(readFileSync(realmPath, 'utf8'));

describe('mobile Keycloak client contract', () => {
  it('registers a public PKCE client with an exact application redirect', () => {
    const client = realm.clients.find((entry: { clientId: string }) => entry.clientId === 'dms-mobile');
    expect(client).toMatchObject({
      enabled: true, publicClient: true, standardFlowEnabled: true,
      implicitFlowEnabled: false, directAccessGrantsEnabled: false, serviceAccountsEnabled: false,
      redirectUris: ['dms-mobile://oauth/callback'],
      attributes: {
        'pkce.code.challenge.method': 'S256',
        'post.logout.redirect.uris': 'dms-mobile://oauth/callback',
      },
    });
    expect(client.protocolMappers).toContainEqual(expect.objectContaining({
      protocolMapper: 'oidc-audience-mapper',
      config: expect.objectContaining({ 'included.client.audience': 'api', 'access.token.claim': 'true' }),
    }));
  });
  it('preserves the existing web client', () => {
    expect(realm.clients.find((entry: { clientId: string }) => entry.clientId === 'frontend')).toMatchObject({
      redirectUris: ['http://localhost/*'],
    });
  });
});
