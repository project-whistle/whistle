import { FakeClock, MemoryStore, slowHash } from '../../test/fakes';
import { PinCheck } from './PinCheck';

const PIN = '135790';
const KEY = 'pin-check';

async function start() {
  const [clock, store] = [new FakeClock(), new MemoryStore()];
  let ids = 0;
  const open = () => new PinCheck({ clock, store, slowHash, newId: () => `salt-${++ids}` });
  const pin = open();
  await pin.remember(PIN);
  const record = () => JSON.parse(store.values.get(KEY)!) as Record<string, unknown>;
  return { clock, store, pin, open, record };
}

it('knows the PIN without keeping it', async () => {
  const { pin, store } = await start();
  expect(await pin.check(PIN)).toBeNull();
  expect(await pin.check('000000')).toBe('wrong');
  expect(store.values.get(KEY)).not.toContain(PIN);
});

it.each([
  ['nothing', null],
  ['no JSON', '{'],
  ['null', 'null'],
  ['an older form', JSON.stringify({ salt: 's', digest: 'd', wrong: 0, until: 0 })],
])('cannot tell when the phone holds %s', async (_, text) => {
  const { pin, store } = await start();
  if (text === null) store.values.delete(KEY);
  else store.values.set(KEY, text);
  expect(await pin.check(PIN)).toBe('unavailable');
});

it.each([{ wrong: -1 }, { wrong: 1.5 }, { wrong: null }, { wrong: 99 }, { salt: '' }, { hash: '' }, { version: 3 }])(
  'cannot tell with a damaged record: %p',
  async (part) => {
    const { pin, store, record } = await start();
    store.values.set(KEY, JSON.stringify({ ...record(), ...part }));
    expect(await pin.check(PIN)).toBe('unavailable');
  },
);

it('compares nothing when it cannot read, or cannot count the try', async () => {
  const { pin, store } = await start();
  const read = jest.spyOn(store, 'get').mockRejectedValue(new Error('locked'));
  expect(await pin.check(PIN)).toBe('unavailable');
  read.mockRestore();
  const write = jest.spyOn(store, 'set').mockRejectedValue(new Error('full'));
  for (let i = 0; i < 10; i++) expect(await pin.check('000000')).toBe('unavailable');
  expect(await pin.check(PIN)).toBe('unavailable');
  write.mockRestore();
  expect(await pin.check(PIN)).toBeNull();
});

it('does not fail when a new PIN cannot be saved', async () => {
  const { pin, store } = await start();
  const back = await pin.setAside();
  jest.spyOn(store, 'set').mockRejectedValue(new Error('full'));
  await expect(pin.remember('246802')).resolves.toBeUndefined();
  await expect(back!()).resolves.toBeUndefined();
  expect(await pin.check(PIN)).toBe('unavailable');
});

it('counts every one of many tries at the same moment', async () => {
  const { pin, record } = await start();
  const results = await Promise.all(Array.from({ length: 12 }, () => pin.check('000000')));
  expect(results.filter((result) => result === 'wrong')).toHaveLength(5);
  expect(results.filter((result) => result === 'too_many')).toHaveLength(7);
  expect(record().wrong).toBe(5);
});

it('makes people wait a real minute, whatever the time of day says, and from anew after a restart', async () => {
  const { pin, clock, open } = await start();
  for (let i = 0; i < 5; i++) await pin.check('000000');
  clock.wrongBy = 24 * 3600_000;
  expect(await pin.check(PIN)).toBe('too_many');
  clock.sleep(59_999);
  expect(await pin.check(PIN)).toBe('too_many');
  const restarted = open();
  expect(await restarted.check(PIN)).toBe('too_many');
  clock.sleep(59_999);
  expect(await restarted.check(PIN)).toBe('too_many');
  clock.sleep(1);
  expect(await restarted.check(PIN)).toBeNull();
});

it('keeps the count over a restart', async () => {
  const { pin, open } = await start();
  for (let i = 0; i < 4; i++) await pin.check('000000');
  const restarted = open();
  expect(await restarted.check('000000')).toBe('wrong');
  expect(await restarted.check(PIN)).toBe('too_many');
});
