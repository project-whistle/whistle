import { FakeClock, MemoryStore, PIN } from '../../test/fakes';
import { createWhistleApi } from '../api/WhistleApi';
import type { CreateEvent, LocationSample } from '../domain/types';
import { MockBackend } from './MockBackend';

/** The rules of contract 0.2 for positions, as the stand-in backend follows them. */
async function start() {
  const clock = new FakeClock();
  let ids = 0;
  const newId = () => `id-${++ids}`;
  const backend = new MockBackend(clock, new MemoryStore(), { scenario: 'nobody', source: 'app' }, newId);
  const api = createWhistleApi(backend);
  const settle = async <T>(work: Promise<T>): Promise<T> => {
    work.catch(() => undefined);
    await clock.advance(350);
    return work;
  };
  await settle(api.setPin({ pin: PIN }, newId()));
  const sample = async (age_ms = 0): Promise<LocationSample> => {
    const { time_anchor } = await settle(api.getLocationClock());
    return { lat: 0, lng: 0, accuracy_m: 15, age_ms, time_anchor };
  };
  const create = (location: LocationSample | null, key = newId()) => {
    const body: CreateEvent = {
      level: 'need_help',
      mode: 'B',
      friend_radius_mi: 5,
      silent: false,
      device_created_at: '1970-01-01T00:00:00Z',
      location,
    };
    return settle(api.createEvent(body, key));
  };
  const put = (id: string, seq: number, location: LocationSample) => settle(api.updateLocation(id, seq, location, newId()));
  return { clock, api, settle, sample, create, put };
}
const stale = { status: 409, code: 'STALE_LOCATION' };
/** The reply with the anchor and the request with the position each take this long. */
const TRIP = 350;

it.each([0, 60_000])('takes a position that is %d ms old', async (age) => {
  const { create, sample } = await start();
  const event = await create(await sample(age));
  expect(event.location_status).toBe('fresh');
});

it.each([-1, 0.5, 60_001, NaN, '1' as unknown as number])('refuses the age %p as nonsense', async (age) => {
  const { create, sample, api, settle } = await start();
  await expect(create(await sample(age))).rejects.toMatchObject({ status: 400 });
  expect(await settle(api.getActiveEvent())).toBeNull();
});

it('refuses an absolute time as in contract 0.1', async () => {
  const { create } = await start();
  const old = { lat: 0, lng: 0, accuracy_m: 15, captured_at: '2026-01-01T00:00:00Z' } as unknown as LocationSample;
  await expect(create(old)).rejects.toMatchObject({ status: 400 });
});

it.each([
  [60_000, 'fresh'],
  [60_001, 'unavailable'],
])('creates the call with an anchor that is %d ms old, and the position is %s', async (age, status) => {
  const { create, sample, clock } = await start();
  const location = await sample();
  await clock.advance(age - TRIP);
  expect(await create(location)).toMatchObject({ status: 'active', location_status: status });
});

it('creates the call with an unknown anchor, and takes a good position later', async () => {
  const { create, put, sample, api, settle } = await start();
  const event = await create({ ...(await sample()), time_anchor: 'of-somebody-else' });
  expect(event).toMatchObject({ location_status: 'unavailable', notification_state: 'unconfirmed', radius_mi: null });
  await expect(put(event.id, 1, { ...(await sample()), time_anchor: 'forged' })).rejects.toMatchObject(stale);
  await put(event.id, 1, await sample());
  expect(await settle(api.getEvent(event.id))).toMatchObject({ location_status: 'fresh', radius_mi: 0.5 });
});

it('keeps the newest position when older ones arrive late or twice', async () => {
  const { create, put, sample, api, settle } = await start();
  const event = await create(null);
  const early = await sample();
  const late = await sample();
  await expect(put(event.id, 2, late)).rejects.toMatchObject(stale);
  expect(await put(event.id, 1, late)).toEqual({ accepted_seq: 1, location_status: 'fresh' });
  await expect(put(event.id, 1, late)).rejects.toMatchObject(stale);
  await expect(put(event.id, 3, late)).rejects.toMatchObject(stale);
  await expect(put(event.id, 2, early)).rejects.toMatchObject(stale);
  expect(await settle(api.getLocationState(event.id))).toEqual({ accepted_seq: 1, location_status: 'fresh' });
});

it('does not make a position newer by sending the call again', async () => {
  const { create, sample, clock, api, settle } = await start();
  const location = await sample();
  const event = await create(location, 'same-key');
  await clock.advance(70_000);
  expect(await create(location, 'same-key')).toMatchObject({ id: event.id, location_status: 'stale' });
  await settle(api.disarm(event.id, PIN, 'd1'));
  expect(await create(location, 'same-key')).toMatchObject({ id: event.id, status: 'ended' });
  await expect(settle(api.disarm(event.id, PIN, 'd2'))).rejects.toMatchObject({ code: 'EVENT_ENDED' });
});
