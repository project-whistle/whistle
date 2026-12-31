import type { HttpRequest, HttpResponse, Transport } from '../api/transport';
import { TransportError } from '../api/transport';
import { wait, type Clock } from '../core/clock';
import type { World } from '../mock/scenarios';

/** Injects faults around another transport. Only wired up in developer builds. */
export class FaultTransport implements Transport {
  private lostReplies = 0;

  constructor(
    private readonly inner: Transport,
    private readonly clock: Clock,
    private readonly world: World,
  ) {}

  async send(request: HttpRequest): Promise<HttpResponse> {
    const creating = request.method === 'POST' && request.path === '/events';
    switch (this.world.scenario) {
      case 'offline':
        await wait(this.clock, 200);
        throw new TransportError('offline');
      case 'rejected':
        if (!creating) break;
        await wait(this.clock, 350);
        return { status: 403, body: { error: { code: 'ACTION_DENIED', retryable: false }, trace_id: 'fault' } };
      case 'reply_lost':
        // The request arrives, but its answer does not. Two times, then all is well.
        if (!creating || this.lostReplies >= 2) break;
        this.lostReplies++;
        await this.inner.send(request);
        await wait(this.clock, 1_500);
        throw new TransportError('timeout');
    }
    if (creating) this.lostReplies = 0;
    return this.inner.send(request);
  }
}
