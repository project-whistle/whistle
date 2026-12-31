import type { CreateEvent, ExactLocation, NotifySettings, OwnEvent, PinChange } from '../domain/types';
import { asAccepted, asNotifySettings, asOwnEvent, BadDataError, record } from './decode';
import { TransportError, type HttpRequest, type Transport } from './transport';

export type ApiErrorKind = 'offline' | 'timeout' | 'bad_data' | 'http';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status: number | null = null,
    readonly code: string | null = null,
    readonly retryAfterS: number | null = null,
  ) {
    super(code ?? kind);
    this.name = 'ApiError';
  }

  /** The request may or may not have taken effect, so only a same-key retry is safe. */
  get outcomeUnknown(): boolean {
    return this.kind !== 'http' || this.status === 429 || (this.status !== null && this.status >= 500);
  }
}

export interface WhistleApi {
  getSettings(): Promise<NotifySettings>;
  setPins(change: PinChange, key: string): Promise<void>;
  getActiveEvent(): Promise<OwnEvent | null>;
  getEvent(id: string): Promise<OwnEvent>;
  createEvent(input: CreateEvent, key: string): Promise<OwnEvent>;
  updateLocation(id: string, seq: number, location: ExactLocation, key: string): Promise<void>;
  /** Resolves the same way for the real and the decoy PIN. */
  disarm(id: string, pin: string, key: string): Promise<void>;
}

export function createWhistleApi(transport: Transport): WhistleApi {
  async function call(request: HttpRequest): Promise<unknown> {
    let response;
    try {
      response = await transport.send(request);
    } catch (error) {
      // Whatever went wrong, the screen must get an answer. Unexpected means "unclear".
      throw new ApiError(error instanceof TransportError ? error.kind : 'timeout');
    }
    const { status, body, retryAfterS } = response;
    if (status >= 200 && status < 300) {
      return decode(() => {
        const envelope = record(body);
        if (!('data' in envelope)) throw new BadDataError('data');
        return envelope.data;
      });
    }
    const code = decode(() => {
      const value = record(record(body).error).code;
      if (typeof value !== 'string') throw new BadDataError('error.code');
      return value;
    });
    throw new ApiError('http', status, code, retryAfterS ?? null);
  }

  function decode<T>(read: () => T): T {
    try {
      return read();
    } catch (error) {
      if (error instanceof BadDataError) throw new ApiError('bad_data');
      throw error;
    }
  }

  return {
    async getSettings() {
      const data = await call({ method: 'GET', path: '/me' });
      return decode(() => asNotifySettings(record(data).settings));
    },
    async setPins(change, idempotencyKey) {
      await call({ method: 'PUT', path: '/me/disarm', body: change, idempotencyKey });
    },
    async getActiveEvent() {
      const data = await call({ method: 'GET', path: '/events/active' });
      return data === null ? null : decode(() => asOwnEvent(data));
    },
    async getEvent(id) {
      const data = await call({ method: 'GET', path: `/events/${id}` });
      return decode(() => asOwnEvent(data));
    },
    async createEvent(body, idempotencyKey) {
      const data = await call({ method: 'POST', path: '/events', body, idempotencyKey });
      return decode(() => asOwnEvent(data));
    },
    async updateLocation(id, seq, location, idempotencyKey) {
      await call({
        method: 'PUT',
        path: `/events/${id}/location`,
        body: { seq, location },
        idempotencyKey,
      });
    },
    async disarm(id, pin, idempotencyKey) {
      const data = await call({
        method: 'POST',
        path: `/events/${id}/disarm`,
        body: { pin },
        idempotencyKey,
      });
      decode(() => asAccepted(data));
    },
  };
}
