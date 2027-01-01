import { FakeClock } from '../../test/fakes';
import type { Fix } from '../adapters/types';
import { ApiError, type WhistleApi } from '../api/WhistleApi';
import { LocationSampler } from './LocationSampler';

const here = { lat: 0, lng: 0, accuracy_m: 15 };

function start({ latencyMs = 100, expiresInMs = 60_000 } = {}) {
  const clock = new FakeClock();
  let asked = 0;
  const api = {
    getLocationClock: jest.fn(async () => {
      const time_anchor = `anchor-${++asked}`;
      await new Promise<void>((done) => void clock.after(latencyMs, done));
      return { time_anchor, expires_in_ms: expiresInMs };
    }),
  };
  const measure = jest.fn(async (): Promise<Fix | null> => ({ ...here, takenAt: clock.elapsed() }));
  const sampler = new LocationSampler({ api: api as unknown as WhistleApi, clock, location: { current: measure } });
  return {
    clock,
    api,
    measure,
    sampler,
    async sample(ms = 3_000) {
      const sample = sampler.sample();
      await clock.advance(ms);
      return sample;
    },
  };
}

it('asks for the time first and measures after that', async () => {
  const { sample, api, measure } = start();
  expect(await sample()).toEqual({
    ...here,
    age_ms: 0,
    time_anchor: 'anchor-1',
  });
  expect(api.getLocationClock.mock.invocationCallOrder[0]!).toBeLessThan(measure.mock.invocationCallOrder[0]!);
});

it('counts the age with a clock that nobody can set', async () => {
  const { sample, clock, measure } = start();
  measure.mockImplementation(async () => {
    const takenAt = clock.elapsed();
    await new Promise<void>((done) => void clock.after(700, done));
    clock.wrongBy = -24 * 3600_000;
    return { ...here, takenAt };
  });
  expect(await sample()).toMatchObject({ age_ms: 700 });
});

it.each([
  ['of unknown age', () => null],
  ['from before the anchor', (now: number) => now - 1],
  ['from the future', (now: number) => now + 1],
  ['at no moment at all', () => NaN],
])('sends no position %s', async (_, takenAt) => {
  const { sample, measure, clock } = start();
  measure.mockImplementation(async () => ({ ...here, takenAt: takenAt(clock.elapsed()) }));
  expect(await sample()).toBe('missing');
});

it.each([{ lat: 91 }, { lng: NaN }, { accuracy_m: 0 }, { accuracy_m: Infinity }])(
  'sends no impossible position: %p',
  async (part) => {
    const { sample, measure, clock } = start();
    measure.mockImplementation(async () => ({ ...here, ...part, takenAt: clock.elapsed() }));
    expect(await sample()).toBe('missing');
  },
);

it('tells apart a phone without a position and a backend without an answer, and never waits long', async () => {
  const { sample, sampler, clock, api, measure } = start();
  measure.mockResolvedValue(null);
  expect(await sample()).toBe('missing');
  measure.mockRejectedValue(new Error('no permission'));
  expect(await sample()).toBe('missing');
  api.getLocationClock.mockRejectedValue(new Error('offline'));
  await clock.advance(10_000);
  expect(await sample()).toBe('unconfirmed');
  api.getLocationClock.mockImplementation(() => new Promise(() => undefined));
  let done = false;
  void sampler.sample().then(() => (done = true));
  await clock.advance(1_999);
  expect(done).toBe(false);
  await clock.advance(1);
  expect(done).toBe(true);
});

it('gives up a position whose anchor ran out on the way', async () => {
  const { sample } = start({ latencyMs: 900, expiresInMs: 900 });
  expect(await sample()).toBe('missing');
  const inTime = start({ latencyMs: 899, expiresInMs: 900 });
  expect(await inTime.sample()).toMatchObject({ age_ms: 0 });
});

it('uses an anchor again only for a few seconds, and asks once for two at the same time', async () => {
  const { sampler, clock, api } = start();
  void sampler.sample();
  void sampler.sample();
  await clock.advance(1_000);
  expect(api.getLocationClock).toHaveBeenCalledTimes(1);
  void sampler.sample(true);
  await clock.advance(1_000);
  expect(api.getLocationClock).toHaveBeenCalledTimes(2);
  await clock.advance(5_000);
  void sampler.sample();
  await clock.advance(1_000);
  expect(api.getLocationClock).toHaveBeenCalledTimes(3);
});

it('stops asking when told to wait, and uses the last anchor as long as it is good', async () => {
  const { sample, api } = start();
  await sample(10_000);
  api.getLocationClock.mockRejectedValue(new ApiError('http', 429, 'RATE_LIMITED', 60));
  expect(await sample()).toBe('unconfirmed');
  expect(await sample(50_000)).toMatchObject({ time_anchor: 'anchor-1' });
  // The anchor has run out, and a minute is not over yet.
  expect(await sample()).toBe('unconfirmed');
  expect(api.getLocationClock).toHaveBeenCalledTimes(2);
  await sample(10_000);
  await sample();
  expect(api.getLocationClock).toHaveBeenCalledTimes(3);
});
