import { useMemo } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { config } from '../config';
import { createApi } from './client';

export function useApi() {
  const { accessToken, clear } = useAuth();
  return useMemo(() => createApi(config.apiUrl, accessToken, clear), [accessToken, clear]);
}
