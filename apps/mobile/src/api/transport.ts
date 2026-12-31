export type HttpRequest = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  /** Required on every write. A retry must reuse the key and the exact body. */
  idempotencyKey?: string;
};

export type HttpResponse = { status: number; body: unknown; retryAfterS?: number };

/** Throws TransportError when there was no usable answer. */
export interface Transport {
  send(request: HttpRequest): Promise<HttpResponse>;
}

export class TransportError extends Error {
  constructor(readonly kind: 'offline' | 'timeout') {
    super(kind);
    this.name = 'TransportError';
  }
}
