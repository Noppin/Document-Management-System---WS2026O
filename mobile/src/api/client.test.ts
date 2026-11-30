import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApi, type ApiFetch } from './client';

function setup(response = new Response('[]', { status: 200 })) {
  const fetcher = vi.fn<ApiFetch>().mockResolvedValue(response);
  const token = vi.fn().mockResolvedValue('access-token');
  const clear = vi.fn().mockResolvedValue(undefined);
  return { fetcher, token, clear, api: createApi('http://server/api', token, clear, fetcher) };
}

describe('mobile API client', () => {
  it('loads documents through the nginx API prefix with a bearer token', async () => {
    const { api, fetcher } = setup();
    expect(await api.documents()).toEqual([]);
    expect(fetcher).toHaveBeenCalledWith('http://server/api/documents', {
      signal: expect.any(AbortSignal), headers: { Accept: 'application/json', Authorization: 'Bearer access-token' },
    });
  });
  it('loads an individual document and encodes its ID', async () => {
    const { api, fetcher } = setup(new Response('{"id":"one"}'));
    expect(await api.document('one/two')).toEqual({ id: 'one' });
    expect(fetcher.mock.calls[0][0]).toBe('http://server/api/documents/one%2Ftwo');
  });
  it('preserves the AI summary returned by the document endpoint', async () => {
    const { api } = setup(new Response(JSON.stringify({ id: 'one', aiSummary: 'A project overview.' })));
    expect(await api.document('one')).toMatchObject({ id: 'one', aiSummary: 'A project overview.' });
  });
  it('clears the session on unauthorized responses', async () => {
    const { api, clear } = setup(new Response(null, { status: 401 }));
    await expect(api.documents()).rejects.toMatchObject({ status: 401 });
    expect(clear).toHaveBeenCalledOnce();
  });
  it('handles missing documents with an empty response body', async () => {
    const { api } = setup(new Response(null, { status: 404 }));
    await expect(api.document('missing')).rejects.toEqual(new ApiError('Document not found.', 404));
  });
  it('reads application/problem+json error details', async () => {
    const { api } = setup(new Response('{"detail":"Storage unavailable"}', { status: 503 }));
    await expect(api.documents()).rejects.toThrow('Storage unavailable');
  });
  it('reports network failures with actionable feedback', async () => {
    const { api, fetcher } = setup();
    fetcher.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.documents()).rejects.toThrow('Check the server, device network');
  });
  it('forwards cancellation without replacing the abort error', async () => {
    const { api, fetcher } = setup();
    const controller = new AbortController();
    controller.abort();
    const error = new Error('Aborted');
    fetcher.mockRejectedValue(error);
    await expect(api.documents(controller.signal)).rejects.toBe(error);
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
  it('does not issue unauthenticated requests when token resolution fails', async () => {
    const { api, token, fetcher } = setup();
    token.mockRejectedValue(new Error('Session expired'));
    await expect(api.documents()).rejects.toThrow('Session expired');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('aborts a stalled request after 15 seconds', async () => {
    vi.useFakeTimers();
    try {
      const { api, fetcher } = setup();
      fetcher.mockImplementation((_, init) => new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      }));
      const result = expect(api.documents()).rejects.toThrow('Cannot reach the API');
      await vi.advanceTimersByTimeAsync(15000);
      await result;
    } finally { vi.useRealTimers(); }
  });
});
