import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as AuthSession from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { config, issuer } from '../config';
import { Session, Tokens } from './session';

WebBrowser.maybeCompleteAuthSession();
const storageKey = 'dms-mobile-session';
const redirectUri = AuthSession.makeRedirectUri({ scheme: 'dms-mobile', path: 'oauth/callback' });

function toTokens(response: AuthSession.TokenResponse): Tokens {
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    idToken: response.idToken,
    expiresIn: response.expiresIn,
    issuedAt: response.issuedAt,
  };
}

type Auth = {
  ready: boolean;
  signedIn: boolean;
  busy: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  accessToken: () => Promise<string>;
  clear: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const currentTokens = useRef<Tokens | null>(null);
  const storageQueue = useRef(Promise.resolve());
  const discovery = useRef<Promise<AuthSession.DiscoveryDocument> | null>(null);
  const getDiscovery = () => {
    discovery.current ??= AuthSession.fetchDiscoveryAsync(issuer).catch((error: unknown) => {
      discovery.current = null;
      throw error;
    });
    return discovery.current;
  };
  const [session] = useState(() => new Session(
    async (refreshToken) => {
      const response = await AuthSession.refreshAsync({ clientId: config.clientId, refreshToken }, await getDiscovery());
      return toTokens(response);
    },
    async (tokens) => {
      currentTokens.current = tokens;
      setSignedIn(tokens !== null);
      // Serialize writes so logout wins over an earlier refresh write.
      const write = storageQueue.current.catch(() => {}).then(() => tokens
        ? SecureStore.setItemAsync(storageKey, JSON.stringify(tokens))
        : SecureStore.deleteItemAsync(storageKey));
      storageQueue.current = write;
      await write;
    },
  ));

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const stored = await SecureStore.getItemAsync(storageKey);
        if (!active || !stored) return;
        const tokens = JSON.parse(stored) as Tokens;
        if (typeof tokens.accessToken !== 'string' || typeof tokens.issuedAt !== 'number') {
          throw new Error('Stored session is invalid. Please sign in again.');
        }
        await session.set(tokens);
        await session.accessToken();
      } catch {
        if (active) {
          await session.set(null).catch(() => {});
          setError('Your previous session could not be restored. Please sign in again.');
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => { active = false; };
  }, [session]);

  async function login() {
    setBusy(true);
    setError(null);
    try {
      const endpoints = await getDiscovery();
      const request = new AuthSession.AuthRequest({
        clientId: config.clientId,
        redirectUri,
        responseType: AuthSession.ResponseType.Code,
        scopes: ['openid', 'profile', 'email'],
        usePKCE: true,
      });
      const result = await request.promptAsync(endpoints);
      if (result.type === 'cancel' || result.type === 'dismiss') return;
      if (result.type !== 'success' || !result.params.code || !request.codeVerifier) {
        throw new Error('Sign-in failed. Check Keycloak and the registered mobile redirect URI.');
      }
      const tokens = await AuthSession.exchangeCodeAsync({
        clientId: config.clientId,
        code: result.params.code,
        redirectUri,
        extraParams: { code_verifier: request.codeVerifier },
      }, endpoints);
      await session.set(toTokens(tokens));
    } catch {
      await session.set(null).catch(() => {});
      setError('Sign-in failed. Check your network, Keycloak URL and mobile client configuration.');
    } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    setError(null);
    const idToken = currentTokens.current?.idToken;
    try {
      await session.set(null);
      const endpoints = await getDiscovery();
      if (endpoints.endSessionEndpoint) {
        const params = new URLSearchParams({ client_id: config.clientId, post_logout_redirect_uri: redirectUri });
        if (idToken) params.set('id_token_hint', idToken);
        await WebBrowser.openAuthSessionAsync(`${endpoints.endSessionEndpoint}?${params}`, redirectUri);
      }
    } catch {
      setError('Signed out locally. Keycloak logout could not be completed; a browser session may remain.');
    } finally { setBusy(false); }
  }

  const accessToken = useCallback(() => session.accessToken(), [session]);
  const clear = useCallback(() => session.set(null), [session]);

  return <Context.Provider value={{
    ready, signedIn, busy, error, login, logout,
    accessToken, clear,
  }}>{children}</Context.Provider>;
}

export function useAuth(): Auth {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider is missing.');
  return value;
}
