import { phone, PIN } from '../../test/fakes';
import { route } from './geo';

const writes = (device: Awaited<ReturnType<typeof phone>>, path: string) =>
  device.requests.filter((r) => r.method !== 'GET' && r.path.startsWith(path));

describe('settings', () => {
  it('shows a change only once it is confirmed', async () => {
    const device = await phone();
    device.world.scenario = 'offline';
    const change = device.services.settings.change({ silent: true });
    await device.clock.advance(60_000);
    expect(await change).toBe('unconfirmed');
    expect(device.services.settings.getState()).toMatchObject({ silent: false });
  });

  it('puts a change on top of one from another phone', async () => {
    const device = await phone();
    await device.settle(device.services.api.changeSettings(1, { mode: 'AB' }, 'other-phone'));
    expect(await device.settle(device.services.settings.change({ silent: true }))).toBeNull();
    expect(device.services.settings.getState()).toMatchObject({ mode: 'AB', silent: true, version: 3 });
  });

  it('still gets a call for help out when the settings are out of date', async () => {
    const device = await phone();
    await device.settle(device.services.api.changeSettings(1, { mode: 'AB' }, 'other-phone'));
    await device.callForHelp();
    expect(device.help.getState().phase).toBe('active');
    const [first, second] = device.creates();
    expect(first!.body).toMatchObject({ mode: 'B' });
    expect(second!.body).toMatchObject({ mode: 'AB' });
    expect(second!.idempotencyKey).not.toBe(first!.idempotencyKey);
  });

  it('stays silent after a start without a connection', async () => {
    const device = await phone();
    await device.settle(device.services.settings.change({ silent: true }));
    device.world.scenario = 'offline';
    await device.relaunch();
    await device.clock.advance(10_000);
    expect(device.services.settings.getState()).toMatchObject({ silent: true });
    device.world.scenario = 'responders';
    await device.clock.advance(60_000);
    await device.callForHelp();
    expect(device.help.getState().phase).toBe('active');
    expect(device.creates().at(-1)!.body).toMatchObject({ silent: true });
    expect(device.siren.start).not.toHaveBeenCalled();
  });
});

describe('being reachable', () => {
  it('reports a map square, never the position, and keeps doing so', async () => {
    const device = await phone();
    await device.clock.advance(60_000);
    const sent = writes(device, '/me/presence');
    expect(sent.length).toBeGreaterThanOrEqual(2);
    expect(sent[0]!.body).toEqual({ device_id: expect.any(String), cell_id: 'g:22500:45000' });
    expect(await device.settle(device.services.api.getNearby())).toMatchObject({ available: true });
  });

  it('leaves right away when calls are turned off, and stays away', async () => {
    const device = await phone();
    await device.clock.advance(1_000);
    device.requests.length = 0;
    await device.settle(device.services.settings.change({ receive_alerts: false }));
    await device.clock.advance(120_000);
    expect(writes(device, '/me/presence').map((r) => r.method)).toEqual(['DELETE']);
    expect(await device.settle(device.services.api.getNearby())).toMatchObject({ available: false, count: null });
  });

  it('says nothing about the place when it is not known', async () => {
    const device = await phone({ scenario: 'no_location' });
    await device.clock.advance(60_000);
    expect(writes(device, '/me/presence')).toHaveLength(0);
  });
});

describe('friends', () => {
  it('become friends only after both sides agreed', async () => {
    const device = await phone();
    const { friends } = device.services;
    const invite = await device.settle(friends.invite());
    expect(invite).toMatchObject({ code: expect.stringMatching(/^TEST-/) });
    await device.clock.advance(6_000);
    await device.settle(friends.refresh());
    expect(friends.getState()).toMatchObject({ friends: [], requests: [{ direction: 'incoming' }] });
    await device.settle(friends.decide(friends.getState().requests[0]!.id, 'accept'));
    expect(friends.getState()).toMatchObject({ friends: [{ display_name: 'Alex (test)' }], requests: [] });
  });

  it('declines without adding anyone', async () => {
    const device = await phone();
    const { friends } = device.services;
    await device.backend.simulateFriendRequest();
    await device.settle(friends.refresh());
    await device.settle(friends.decide(friends.getState().requests[0]!.id, 'decline'));
    expect(friends.getState()).toMatchObject({ friends: [], requests: [] });
  });

  it('refuses a wrong code, and waits for the other side after a right one', async () => {
    const device = await phone();
    const { friends } = device.services;
    expect(await device.settle(friends.request('nonsense'))).toBe('refused');
    void friends.request('TEST-1234');
    await device.clock.advance(1_500);
    expect(friends.getState()).toMatchObject({ friends: [], requests: [{ direction: 'outgoing' }] });
    await device.clock.advance(6_000);
    await device.settle(friends.refresh());
    expect(friends.getState()).toMatchObject({ friends: [{ blocked: false }], requests: [] });
  });

  it('notifies the friends who are switched on, and no strangers in friends mode', async () => {
    const device = await phone();
    const { friends, settings } = device.services;
    void friends.request('TEST-1234');
    await device.clock.advance(8_000);
    await device.settle(friends.refresh());
    await device.settle(settings.change({ mode: 'A' }));
    await device.callForHelp();
    await device.clock.advance(60_000);
    expect(device.help.getState()).toMatchObject({
      event: { radius_mi: null, notification_state: 'accepted', responder_count: 1 },
    });
    await device.enterPin(PIN);
    const { id } = friends.getState().friends[0]!;
    await device.settle(friends.change(id, { notify_on_my_whistle: false }));
    await device.callForHelp();
    expect(device.help.getState()).toMatchObject({ event: { radius_mi: null, notification_state: 'unconfirmed' } });
  });

  it('keeps the old list and says so when a change is not confirmed', async () => {
    const device = await phone();
    const { friends } = device.services;
    await device.backend.simulateAlert('need_help', true);
    await device.settle(friends.refresh());
    device.world.scenario = 'offline';
    const removal = friends.remove(friends.getState().friends[0]!.id);
    await device.clock.advance(60_000);
    expect(await removal).toBe('unconfirmed');
    expect(friends.getState()).toMatchObject({ connected: false, friends: [{}] });
    expect(new Set(writes(device, '/friends/').map((r) => r.idempotencyKey)).size).toBe(1);
  });
});

describe('simulated recordings', () => {
  const DAY = 24 * 3600_000;
  const record = async (level: 'need_help' | 'help_now') => {
    const device = await phone();
    device.help.press(level);
    await device.clock.advance(40_000);
    const running = await device.services.recordings.list();
    expect(await device.services.recordings.remove(running[0]!.id)).toBe(false);
    await device.enterPin(PIN);
    await device.clock.advance(60_000);
    const [recording] = await device.services.recordings.list();
    return { device, recording: recording!, recordings: device.services.recordings };
  };

  it('locks "help me now" for 30 days and then deletes it', async () => {
    const { device, recording, recordings } = await record('help_now');
    expect(recording.locked_until! - recording.ended_at!).toBe(30 * DAY);
    expect(recording.parts.uploaded).toBe(recording.parts.total);
    expect(await recordings.remove(recording.id)).toBe(false);
    device.clock.sleep(30 * DAY);
    expect(await recordings.list()).toHaveLength(0);
  });

  it('lets "I need help" be exported and deleted early', async () => {
    const { device, recording, recordings } = await record('need_help');
    expect(recording.locked_until).toBeNull();
    await recordings.export(recording.id);
    expect((await recordings.list())[0]!.export).toBe('preparing');
    device.clock.sleep(5_000);
    expect((await recordings.list())[0]!.export).toBe('ready');
    expect(await recordings.remove(recording.id)).toBe(true);
    expect(await recordings.list()).toHaveLength(0);
  });
});

it('works out direction and distance', () => {
  const here = { lat: 0, lng: 0 };
  expect(route(here, { lat: 0.0145, lng: 0 })).toEqual({ towards: 'N', miles: 1 });
  expect(route(here, { lat: 0, lng: -0.0145 })).toEqual({ towards: 'W', miles: 1 });
  expect(route({ lat: 0, lng: 179.99 }, { lat: 0, lng: -179.99 })).toMatchObject({ towards: 'E', miles: 1.4 });
  expect(route(here, here).miles).toBe(0);
});
