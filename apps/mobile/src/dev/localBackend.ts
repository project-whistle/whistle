import { createHttpTransport } from '../api/httpTransport';
import type { Transport } from '../api/transport';
import { createWhistleApi } from '../api/WhistleApi';
import type { DevBackend } from './DevBackend';

/**
 * The backend from `server/`, running on the same computer as the simulator. Both addresses are
 * this computer only. A real phone cannot reach them, so it always uses the backend in the app.
 */
const API = 'http://127.0.0.1:8786/v1';
/** `scripts/local-backend.mjs`: hands out test tokens and plays the other people. */
const HELPER = 'http://127.0.0.1:8787';

async function helper(path: string, body: object = {}): Promise<unknown> {
  const response = await fetch(HELPER + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`The helper refused ${path}`);
  return response.json();
}

export function createLocalBackend(newId: () => string): { transport: Transport; backend: DevBackend } {
  let token: string | null = null;
  const transport = createHttpTransport({
    baseUrl: API,
    async token(renew) {
      if (renew || token === null) token = ((await helper('/token')) as { token: string }).token;
      return token;
    },
  });
  const backend: DevBackend = {
    truth: () =>
      (helper('/truth') as Promise<{ running: boolean; responders: number; alerts: number }>).catch(() => null),
    async simulateAlert(level, friend) {
      await helper('/call', { level, friend });
    },
    async endAlerts() {
      await helper('/end-calls');
    },
    async simulateFriendRequest() {
      const { code } = await createWhistleApi(transport).createInvite(newId());
      await helper('/use-invite', { code });
    },
    async reset() {
      token = null;
      await helper('/reset');
    },
  };
  return { transport, backend };
}
