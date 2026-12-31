import { TransportError, type HttpRequest, type HttpResponse, type Transport } from './transport';

type Options = {
  baseUrl: string;
  /** `renew` asks for a new one, because the last one was refused. */
  token: (renew: boolean) => Promise<string>;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
};

/** Sends the API calls over HTTP. It never repeats a write by itself, except after a refused token. */
export function createHttpTransport({
  baseUrl,
  token,
  timeoutMs = 8_000,
  fetch = globalThis.fetch,
}: Options): Transport {
  async function once({ method, path, body, idempotencyKey }: HttpRequest, renew: boolean): Promise<HttpResponse> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        Authorization: `Bearer ${await token(renew)}`,
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
      const response = await fetch(baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        signal: abort.signal,
      });
      const text = await response.text();
      const wait = Number(response.headers.get('Retry-After') ?? NaN);
      return {
        status: response.status,
        body: parse(text),
        ...(Number.isFinite(wait) && wait >= 0 ? { retryAfterS: wait } : {}),
      };
    } catch {
      throw new TransportError(abort.signal.aborted ? 'timeout' : 'offline');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async send(request) {
      const response = await once(request, false);
      // A refused token means nothing was done, so the same request may go out again.
      return response.status === 401 ? once(request, true) : response;
    },
  };
}

/** Anything unreadable becomes null, which the checks on every reply then refuse. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
