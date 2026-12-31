import type { HttpResponse } from './transport';
import { ApiError, createWhistleApi } from './WhistleApi';

const event = {
  id: 'e1',
  level: 'need_help',
  status: 'active',
  started_at: '2026-01-01T00:00:00Z',
  ended_at: null,
  revision: 1,
  radius_mi: 0.5,
  responder_count: 0,
  viewer: 'owner',
  exact_location: { lat: 1, lng: 2, accuracy_m: 3, captured_at: '2026-01-01T00:00:00Z' },
  location_status: 'fresh',
  notification_state: 'queued',
  approach: [],
};

const api = (response: HttpResponse) => createWhistleApi({ send: async () => response });
const error = (promise: Promise<unknown>) =>
  promise.then(
    () => Promise.reject(new Error('expected a failure')),
    (reason: unknown) => reason as ApiError,
  );

it('reads an event and drops its coordinates', async () => {
  const result = await api({ status: 200, body: { data: event } }).getEvent('e1');
  expect(result.radius_mi).toBe(0.5);
  expect(JSON.stringify(result)).not.toContain('lat');
});

it('accepts an explicit null for no active event, but not a missing value', async () => {
  expect(await api({ status: 200, body: { data: null } }).getActiveEvent()).toBeNull();
  expect((await error(api({ status: 200, body: {} }).getActiveEvent())).kind).toBe('bad_data');
});

it.each([
  ['level', 'urgent'],
  ['responder_count', -1],
  ['responder_count', 1.5],
  ['radius_mi', '0.5'],
  ['started_at', 'yesterday'],
  ['viewer', 'notified'],
  ['approach', [{ from: 'UP', distance_mi: 1, count: 1 }]],
])('refuses a bad %s', async (field, value) => {
  const failure = await error(api({ status: 200, body: { data: { ...event, [field]: value } } }).getEvent('e1'));
  expect(failure.kind).toBe('bad_data');
});

it('keeps the error code and Retry-After, and knows which results are unclear', async () => {
  const body = (code: string) => ({ error: { code }, trace_id: 't' });
  const busy = await error(api({ status: 429, body: body('RATE_LIMITED'), retryAfterS: 60 }).getActiveEvent());
  expect(busy).toMatchObject({ code: 'RATE_LIMITED', retryAfterS: 60, outcomeUnknown: true });
  expect((await error(api({ status: 503, body: body('TEMPORARILY_UNAVAILABLE') }).getActiveEvent())).outcomeUnknown).toBe(true);
  expect((await error(api({ status: 403, body: body('ACTION_DENIED') }).getActiveEvent())).outcomeUnknown).toBe(false);
});

it('turns an unexpected crash below it into an unclear result', async () => {
  const broken = createWhistleApi({ send: () => Promise.reject(new Error('disk')) });
  expect(await error(broken.setPins({ pin: '111222', decoy_pin: null }, 'k'))).toMatchObject({ outcomeUnknown: true });
});
