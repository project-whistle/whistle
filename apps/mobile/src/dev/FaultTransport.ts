import type { HttpRequest, HttpResponse, Transport } from '../api/transport';
import { TransportError } from '../api/transport';
import { wait, type Clock } from '../core/clock';
import type { World } from '../mock/scenarios';

/** Injects faults around another transport. Only wired up in developer builds. */
export class FaultTransport implements Transport {
  private hits = 0;

  constructor(
    private readonly inner: Transport,
    private readonly clock: Clock,
    private readonly world: World,
  ) {}

  async send(request: HttpRequest): Promise<HttpResponse> {
    const creating = request.method === 'POST' && request.path === '/events';
    // The two moments that matter most: calling for help and answering a call.
    const important = creating || (request.method === 'POST' && request.path.endsWith('/responses'));
    switch (this.world.scenario) {
      case 'offline':
        await wait(this.clock, 200);
        throw new TransportError('offline');
      case 'rejected':
        if (!creating) break;
        return this.refuse(403, 'ACTION_DENIED');
      case 'wrong_clock':
        // What the backend does with positions that seem too old or from the future.
        if (creating) return this.inner.send({ ...request, body: { ...(request.body as object), location: null } });
        if (request.path.endsWith('/location')) return this.refuse(409, 'STALE_LOCATION');
        break;
      case 'reply_lost':
        // The request arrives, but its answer does not. Two times, then all is well.
        if (!important || this.hits >= 2) break;
        this.hits++;
        await this.inner.send(request);
        await wait(this.clock, 1_500);
        throw new TransportError('timeout');
      case 'unavailable':
        if (!important || this.hits >= 2) break;
        this.hits++;
        return this.refuse(503, 'TEMPORARILY_UNAVAILABLE');
      case 'rate_limited':
        if (!creating || this.hits >= 1) break;
        this.hits++;
        return { ...(await this.refuse(429, 'RATE_LIMITED')), retryAfterS: 3 };
    }
    if (important) this.hits = 0;
    return this.inner.send(request);
  }

  private async refuse(status: number, code: string): Promise<HttpResponse> {
    await wait(this.clock, 350);
    return { status, body: { error: { code, retryable: status >= 429 }, trace_id: 'injected-fault' } };
  }
}
