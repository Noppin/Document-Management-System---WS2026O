export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export type DocumentDto = {
  id: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  createdAt: string;
  aiSummary?: string | null;
};

export type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

export function createApi(
  baseUrl: string,
  accessToken: () => Promise<string>,
  unauthorized: () => Promise<void>,
  fetcher: ApiFetch = fetch,
) {
  async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
    const token = await accessToken();
    let response: Response;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) controller.abort();
    const timeout = setTimeout(abort, 15000);
    try {
      response = await fetcher(`${baseUrl}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error('Cannot reach the API. Check the server, device network and mobile/.env.');
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    }
    if (response.status === 401) {
      await unauthorized();
      throw new ApiError('Your session has expired. Please sign in again.', 401);
    }
    if (!response.ok) {
      let message = response.status === 404 ? 'Document not found.' : `Request failed (${response.status}).`;
      try {
        const problem = await response.json() as { detail?: string; title?: string };
        message = problem.detail || problem.title || message;
      } catch { /* Empty/non-JSON error bodies are valid. */ }
      throw new ApiError(message, response.status);
    }
    return await response.json() as T;
  }
  return {
    documents: (signal?: AbortSignal) => request<DocumentDto[]>('/documents', signal),
    document: (id: string, signal?: AbortSignal) => request<DocumentDto>(`/documents/${encodeURIComponent(id)}`, signal),
  };
}
