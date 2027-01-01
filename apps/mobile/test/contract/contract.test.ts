import { at, newId, person, PIN, startBackend, stopBackend, until } from './backend';

const here = { lat: 0, lng: 0 };
const nearby = { lat: 0.0042, lng: 0.0045 };

beforeAll(startBackend);
afterAll(stopBackend);

describe('settings', () => {
  it('reads them, changes them, and refuses an outdated change', async () => {
    const { api } = person(1);
    const before = await api.getSettings();
    expect(before).toMatchObject({ mode: 'B', silent: false, receive_alerts: true, has_disarm: true });
    const after = await api.changeSettings(before.version, { silent: true, friend_radius_mi: 2.5 }, newId());
    expect(after).toMatchObject({ silent: true, friend_radius_mi: 2.5 });
    await expect(api.changeSettings(before.version, { silent: false }, newId())).rejects.toMatchObject({
      status: 409,
      code: 'REVISION_CONFLICT',
    });
    await api.changeSettings(after.version, { silent: false, friend_radius_mi: 5 }, newId());
  });

  it('refuses a bad token', async () => {
    await expect(person(1, 'nonsense').api.getSettings()).rejects.toMatchObject({ status: 401 });
  });
});

describe('calling for help', () => {
  it('creates one event for one key, refuses a second one, and ends only with the right PIN', async () => {
    const { api, call } = person(2);
    expect(await api.getActiveEvent()).toBeNull();
    const key = newId();
    const { mode, friend_radius_mi, silent } = await api.getSettings();
    const body = {
      level: 'help_now' as const,
      mode,
      friend_radius_mi,
      silent,
      device_created_at: new Date().toISOString(),
      location: null,
    };
    const event = await api.createEvent(body, key);
    expect((await api.createEvent(body, key)).id).toBe(event.id);
    expect((await api.getActiveEvent())!.id).toBe(event.id);
    await expect(call('need_help', null)).rejects.toMatchObject({ status: 409, code: 'ACTIVE_EVENT_EXISTS' });
    await expect(api.disarm(event.id, '000000', newId())).rejects.toMatchObject({ status: 403 });
    await api.disarm(event.id, PIN, newId());
    expect(await api.getActiveEvent()).toBeNull();
  });

  it('refuses the same key with other content', async () => {
    const { api, call } = person(7);
    const key = newId();
    const event = await call('help_now', null, key);
    await expect(call('need_help', null, key)).rejects.toMatchObject({ status: 409 });
    expect((await api.getActiveEvent())!.id).toBe(event.id);
    await api.disarm(event.id, PIN, newId());
  });

  it.each([-24 * 3600_000, -125_000, 125_000, 24 * 3600_000])(
    'accepts a call from a phone whose clock is wrong by %d ms, but not its position',
    async (wrongBy) => {
      const { api } = person(7);
      const { mode, friend_radius_mi, silent } = await api.getSettings();
      const wrong = new Date(Date.now() + wrongBy).toISOString();
      const location = { ...at(here), captured_at: wrong };
      const body = { level: 'help_now' as const, mode, friend_radius_mi, silent, device_created_at: wrong, location };
      const event = await api.createEvent(body, newId());
      try {
        expect(event).toMatchObject({ status: 'active', location_status: 'unavailable' });
        await expect(api.updateLocation(event.id, 1, location, newId())).rejects.toMatchObject({
          status: 409,
          code: 'STALE_LOCATION',
        });
      } finally {
        await api.disarm(event.id, PIN, newId());
      }
    },
  );

  it('keeps the newest position when an older one arrives late', async () => {
    const [caller, helper] = [person(7), person(6)];
    const event = await caller.call('help_now', null);
    expect(event.location_status).toBe('unavailable');
    await helper.standAt(here);
    await caller.api.updateLocation(event.id, 2, at(nearby), newId());
    await expect(caller.api.updateLocation(event.id, 1, at(here), newId())).rejects.toMatchObject({
      status: 409,
      code: 'STALE_LOCATION',
    });
    await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    expect((await helper.api.respond(event.id, null, newId())).exact).toMatchObject(nearby);
    await caller.api.disarm(event.id, PIN, newId());
    await helper.api.leaveSquare(newId());
  });

  it('refuses settings that differ from the saved ones', async () => {
    const { api } = person(2);
    const input = {
      level: 'need_help' as const,
      mode: 'A' as const,
      friend_radius_mi: 5,
      silent: false,
      device_created_at: new Date().toISOString(),
      location: null,
    };
    await expect(api.createEvent(input, newId())).rejects.toMatchObject({ status: 400, code: 'INVALID_INPUT' });
  });

  it('slows down PIN guessing and says how long', async () => {
    const { api, call } = person(3);
    const event = await call('need_help', null);
    for (let i = 0; i < 5; i++) {
      await expect(api.disarm(event.id, '000000', newId())).rejects.toMatchObject({ status: 403 });
    }
    await expect(api.disarm(event.id, PIN, newId())).rejects.toMatchObject({ status: 429, retryAfterS: 60 });
  });

  // How a phone that has never seen the PIN finds out whether it is the right one.
  it('confirms a PIN that is set to itself, except during a call', async () => {
    const { api, call } = person(7);
    await expect(api.setPin({ current_pin: '000000', pin: '000000' }, newId())).rejects.toMatchObject({ status: 403 });
    await api.setPin({ current_pin: PIN, pin: PIN }, newId());
    const event = await call('need_help', null);
    await expect(api.setPin({ current_pin: PIN, pin: PIN }, newId())).rejects.toMatchObject({ status: 409 });
    await api.disarm(event.id, PIN, newId());
  });

  it('changes the PIN only with the current one', async () => {
    const { api } = person(4);
    await expect(api.setPin({ pin: '246801' }, newId())).rejects.toMatchObject({ status: 403 });
    await api.setPin({ current_pin: PIN, pin: '246801' }, newId());
    await expect(api.setPin({ current_pin: PIN, pin: '111222' }, newId())).rejects.toMatchObject({ status: 403 });
  });
});

describe('answering a call', () => {
  it('goes from a rough area to the exact place to nothing', async () => {
    const [caller, helper] = [person(5), person(6)];
    await helper.standAt(here);
    const event = await caller.call('help_now', nearby);
    const [alert] = await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    expect(alert).toMatchObject({ id: event.id, viewer: 'notified', exact: null, friend_name: null });
    expect(alert!.approx).not.toBeNull();
    const answered = await helper.api.respond(event.id, '护士', newId());
    expect(answered).toMatchObject({ viewer: 'responded', responded: true, responder_count: 1, exact: nearby });
    await helper.api.reportApproach(event.id, 'SW', 0.4, newId());
    expect(await caller.api.getEvent(event.id)).toMatchObject({
      responder_count: 1,
      approach: [{ from: 'SW', distance_mi: 0.4, count: 1 }],
    });
    // Answering twice counts once, and a direction nobody repeats goes away.
    expect(await helper.api.respond(event.id, '护士', newId())).toMatchObject({ responder_count: 1 });
    await until(() => caller.api.getEvent(event.id), (now) => now.approach.length === 0, 30_000);
    await caller.api.disarm(event.id, PIN, newId());
    expect(await helper.api.getAlerts()).toHaveLength(0);
    expect(await helper.api.getAlert(event.id)).toMatchObject({ status: 'ended', exact: null, approx: null });
    await expect(person(7).api.getAlert(event.id)).rejects.toMatchObject({ status: 404 });
  });

  it('counts people nearby only from five on, and nobody who left', async () => {
    const far = { lat: 10, lng: 10 };
    const people = [8, 9, 10, 11, 12, 13].map((number) => person(number));
    const [me, ...others] = people;
    expect(await me!.api.getNearby()).toMatchObject({ available: false, count: null });
    for (const other of others.slice(0, 4)) await other.standAt(far);
    await me!.standAt(far);
    expect(await me!.api.getNearby()).toMatchObject({ available: true, count: null });
    await others[4]!.standAt(far);
    expect(await me!.api.getNearby()).toMatchObject({ available: true, count: 5, radius_mi: 2 });
    for (const someone of people) await someone.api.leaveSquare(newId());
    expect(await me!.api.getNearby()).toMatchObject({ available: false, count: null });
  });
});

it('makes friends, lets them see more, and cuts them off when blocked', async () => {
  const [me, friend] = [person(14), person(15)];
  const { code } = await me.api.createInvite(newId());
  await friend.api.requestFriend(code, newId());
  await expect(friend.api.requestFriend(code, newId())).rejects.toMatchObject({ status: 404 });
  expect(await friend.api.getFriendRequests()).toMatchObject([{ direction: 'outgoing', status: 'pending' }]);
  // Not in contract 0.1 yet. The app says so instead of pretending.
  await expect(friend.api.requestFriendByPhone('+1 212 555 0101', newId())).rejects.toMatchObject({ status: 400 });
  const [request] = await me.api.getFriendRequests();
  expect(request).toMatchObject({ direction: 'incoming', display_name: 'Synthetic 15' });
  await me.api.decideRequest(request!.id, 'accept', newId());
  const [listed] = await me.api.getFriends();
  expect(listed).toMatchObject({ notify_on_my_whistle: true, receive_their_whistle: true, blocked: false });

  await friend.standAt(here);
  await me.use('A');
  const event = await me.call('need_help', nearby);
  expect(event.radius_mi).toBeNull();
  const [alert] = await until(friend.api.getAlerts, (alerts) => alerts.length > 0);
  expect(alert).toMatchObject({ viewer: 'friend', friend_name: 'Synthetic 14', exact: nearby });
  await until(() => me.api.getEvent(event.id), (now) => now.notification_state === 'accepted');
  await me.api.changeFriend(listed!.id, { blocked: true }, newId());
  await expect(friend.api.getAlert(event.id)).rejects.toMatchObject({ status: 404 });
  expect((await me.api.getFriends())[0]).toMatchObject({ blocked: true });
  await me.api.changeFriend(listed!.id, { blocked: false }, newId());
  await me.api.deleteFriend(listed!.id, newId());
  expect(await me.api.getFriends()).toHaveLength(0);
});

it('runs the whole app logic: one phone calls, the other goes there', async () => {
  const [caller, helper] = [person(1), person(16)];
  const [mine, theirs] = [caller.launch(), helper.launch()];
  try {
    await until(() => helper.requests.map((r) => r.path), (paths) => paths.includes('/me/presence'));
    mine.help.press('help_now');
    await until(mine.help.getState, (state) => state.phase === 'active');
    const { items } = await until(theirs.alerts.getState, (state) => state.items.length > 0);
    theirs.alerts.open(items[0]!.alert.id);
    await theirs.alerts.respond('会急救');
    expect(theirs.alerts.getState().open).toMatchObject({ alert: { responded: true }, route: { miles: 0 } });
    theirs.alerts.startNavigation();
    await until(mine.help.getState, (s) => s.phase === 'active' && s.event.approach.length === 1);
    mine.help.openDisarm();
    await mine.help.submitPin(PIN);
    expect(mine.help.getState().phase).toBe('idle');
    const { open } = await until(theirs.alerts.getState, (state) => state.open?.over === 'ended');
    expect(open).toMatchObject({ navigating: false, route: null, alert: { exact: null, approx: null } });
  } finally {
    mine.dispose();
    theirs.dispose();
  }
});
