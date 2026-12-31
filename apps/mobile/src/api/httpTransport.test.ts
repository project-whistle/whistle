import { createHttpTransport } from './httpTransport';

const answer = (status: number, body: string, headers: Record<string, string> = {}) =>
  ({ status, text: async () => body, headers: { get: (name: string) => headers[name] ?? null } }) as Response;

function setup(...answers: (Response | Error)[]) {
  const fetch = jest.fn(async (_url: string, _init: RequestInit) => {
    const next = answers.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });
  let issued = 0;
  const token = jest.fn(async (renew: boolean) => `token-${renew ? ++issued : issued}`);
  const transport = createHttpTransport({
    baseUrl: 'http://127.0.0.1:1/v1',
    token,
    timeoutMs: 50,
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { transport, fetch };
}
const write = { method: 'POST', path: '/events', body: { a: 1 }, idempotencyKey: 'key-1' } as const;

it('sends the token, the key and the body', async () => {
  const { transport, fetch } = setup(answer(201, '{"data":{}}'));
  expect(await transport.send(write)).toEqual({ status: 201, body: { data: {} } });
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('http://127.0.0.1:1/v1/events');
  expect(init).toMatchObject({
    method: 'POST',
    body: '{"a":1}',
    headers: { Authorization: 'Bearer token-0', 'Idempotency-Key': 'key-1', 'Content-Type': 'application/json' },
  });
});

it('gets one new token after a refused one, and keeps the key', async () => {
  const { transport, fetch } = setup(answer(401, '{}'), answer(401, '{"error":{"code":"AUTH_REQUIRED"}}'));
  expect(await transport.send(write)).toMatchObject({ status: 401 });
  const headers = fetch.mock.calls.map(([, init]) => init.headers as Record<string, string>);
  expect(headers.map((h) => h.Authorization)).toEqual(['Bearer token-0', 'Bearer token-1']);
  expect(headers.map((h) => h['Idempotency-Key'])).toEqual(['key-1', 'key-1']);
});

it('passes on how long to wait', async () => {
  const { transport } = setup(answer(429, '{}', { 'Retry-After': '60' }));
  expect(await transport.send(write)).toMatchObject({ status: 429, retryAfterS: 60 });
});

it('tells a missing connection from a missing answer', async () => {
  const { transport } = setup(new Error('refused'));
  await expect(transport.send(write)).rejects.toMatchObject({ kind: 'offline' });
  const slow = createHttpTransport({
    baseUrl: '',
    token: async () => '',
    timeoutMs: 10,
    fetch: ((_url: string, init: RequestInit) =>
      new Promise((_done, fail) =>
        init.signal!.addEventListener('abort', () => fail(new Error('aborted'))),
      )) as unknown as typeof globalThis.fetch,
  });
  await expect(slow.send(write)).rejects.toMatchObject({ kind: 'timeout' });
});

it('turns an unreadable reply into null', async () => {
  const { transport } = setup(answer(200, '<html>'));
  expect(await transport.send(write)).toEqual({ status: 200, body: null });
});
