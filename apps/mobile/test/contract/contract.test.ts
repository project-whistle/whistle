import { newId, person, PIN, sleep, startBackend, stopBackend, until } from './backend';

/** Positions are sent as in contract 0.2. An older backend cannot take them, so these tests wait for it. */
const from02 = (globalThis as { API_VERSION?: string }).API_VERSION === '0.2' ? it : it.skip;
const STALE = { status: 409, code: 'STALE_LOCATION' };

const here = { lat: 0, lng: 0 };
const nearby = { lat: 0.0042, lng: 0.0045 };

beforeAll(startBackend);
afterAll(stopBackend);

// Whatever the backend makes of positions, a call for help has to come through.
it('calls for help and closes the call again, also without a position', async () => {
  const { launch } = person(12);
  const app = launch(undefined, () => false);
  try {
    app.help.press('need_help');
    const state = await until(app.help.getState, (now) => now.phase === 'active');
    expect(state).toMatchObject({ event: { location_status: 'unavailable', notification_state: 'unconfirmed' } });
    app.help.openDisarm();
    await app.help.submitPin('000000');
    expect(app.help.getState()).toMatchObject({ phase: 'active', disarm: { error: 'wrong' } });
    await app.help.submitPin(PIN);
    expect(app.help.getState().phase).toBe('idle');
  } finally {
    app.dispose();
  }
});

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

describe('sending a position', () => {
  const people = () => [person(7), person(6)] as const;

  from02('gives out an anchor to people who are signed in, and only to them', async () => {
    const before = Date.now();
    const clock = await person(7).api.getLocationClock();
    expect(clock).toMatchObject({ time_anchor: expect.any(String), expires_in_ms: 60_000 });
    expect(Math.abs(clock.server_ms - before)).toBeLessThan(2_000);
    await expect(person(7, 'nonsense').api.getLocationClock()).rejects.toMatchObject({ status: 401 });
  });

  from02('takes every age up to a minute, and refuses nonsense', async () => {
    const { api, call, at } = person(7);
    for (const age of [0, 60_000]) {
      const event = await call('help_now', await at(here, age));
      expect(event.status).toBe('active');
      await api.disarm(event.id, PIN, newId());
    }
    for (const age of [-1, 0.5, 60_001, '1' as unknown as number]) {
      await expect(call('help_now', await at(here, age))).rejects.toMatchObject({ status: 400 });
    }
    const old = { ...here, accuracy_m: 15, captured_at: new Date().toISOString(), time_anchor: '' };
    await expect(call('help_now', old as never)).rejects.toMatchObject({ status: 400 });
    expect(await api.getActiveEvent()).toBeNull();
  });

  from02.each(['somebody else', 'nobody'])('creates the call with an anchor of %s, without the position', async (whose) => {
    const [caller, other] = people();
    const good = await caller.at(here);
    const { time_anchor } = whose === 'nobody' ? { time_anchor: `${good.time_anchor}x` } : await other.at(here);
    const event = await caller.call('help_now', { ...good, time_anchor });
    try {
      expect(event).toMatchObject({
        status: 'active',
        location_status: 'unavailable',
        notification_state: 'unconfirmed',
      });
      await expect(caller.api.updateLocation(event.id, 1, { ...good, time_anchor }, newId())).rejects.toMatchObject(STALE);
      await caller.api.updateLocation(event.id, 2, await caller.at(here), newId());
      expect(await caller.api.getEvent(event.id)).toMatchObject({ location_status: 'fresh' });
    } finally {
      await caller.api.disarm(event.id, PIN, newId());
    }
  });

  from02('leaves out a position whose anchor ran out, and tells people once a good one comes', async () => {
    const [caller, helper] = people();
    const old = await caller.at(here);
    await sleep(60_500);
    const event = await caller.call('help_now', old);
    expect(event).toMatchObject({ status: 'active', location_status: 'unavailable' });
    await helper.standAt(here);
    expect(await helper.api.getAlerts()).toHaveLength(0);
    await caller.api.updateLocation(event.id, 1, await caller.at(nearby), newId());
    const [alert] = await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    expect(alert!.id).toBe(event.id);
    await expect(person(12).api.getAlert(event.id)).rejects.toMatchObject({ status: 404 });
    await caller.api.disarm(event.id, PIN, newId());
    await helper.api.leaveSquare(newId());
  }, 120_000);

  from02('keeps the newest of many that arrive in any order, and counts a repeated one once', async () => {
    const [caller, helper] = people();
    const event = await caller.call('help_now', null);
    await helper.standAt(here);
    const sample = await caller.at(nearby);
    const key = newId();
    await caller.api.updateLocation(event.id, 100, sample, key);
    const { revision } = await caller.api.getEvent(event.id);
    await caller.api.updateLocation(event.id, 100, sample, key);
    expect((await caller.api.getEvent(event.id)).revision).toBe(revision);
    await expect(caller.api.updateLocation(event.id, 99, await caller.at(here), newId())).rejects.toMatchObject(STALE);
    const last = { lat: 0.0052, lng: 0.0045 };
    const fresh = await caller.at(last);
    await Promise.allSettled(
      [105, 101, 110, 103].map((seq) =>
        caller.api.updateLocation(event.id, seq, seq === 110 ? fresh : { ...fresh, ...here }, newId()),
      ),
    );
    await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    expect((await helper.api.respond(event.id, null, newId())).exact).toMatchObject(last);
    await caller.api.disarm(event.id, PIN, newId());
    await helper.api.leaveSquare(newId());
  });

  from02.each([-24 * 3600_000, -121_000, 121_000, 24 * 3600_000])(
    'reaches people nearby from a phone whose clock is wrong by %d ms',
    async (wrongBy) => {
      const [caller, helper] = people();
      await helper.standAt(here);
      const app = caller.launch(() => wrongBy);
      try {
        app.help.press('help_now');
        await until(app.help.getState, (s) => s.phase === 'active' && s.event.location_status === 'fresh');
        await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
        app.help.openDisarm();
        await app.help.submitPin(PIN);
        expect(app.help.getState().phase).toBe('idle');
      } finally {
        app.dispose();
        await helper.api.leaveSquare(newId());
      }
    },
  );

  from02('calls without a position first, and reaches people once the phone has one', async () => {
    const [caller, helper] = people();
    await helper.standAt(here);
    let located = false;
    const app = caller.launch(undefined, () => located);
    try {
      app.help.press('need_help');
      const isMissing = () => {
        const state = app.help.getState();
        return state.phase === 'active' && state.locationIssue === 'missing';
      };
      await until(isMissing, Boolean);
      expect(app.help.getState()).toMatchObject({
        event: { location_status: 'unavailable', notification_state: 'unconfirmed' },
      });
      expect(await helper.api.getAlerts()).toHaveLength(0);
      located = true;
      await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
      app.help.openDisarm();
      await app.help.submitPin(PIN);
    } finally {
      app.dispose();
      await helper.api.leaveSquare(newId());
    }
  });
});

it('finds out on another phone that the call was closed', async () => {
  const { api, launch, call } = person(7);
  const app = launch(undefined, () => false);
  try {
    const event = await call('need_help', null);
    app.setForeground(false);
    app.setForeground(true);
    await until(app.help.getState, (state) => state.phase === 'active');
    await api.disarm(event.id, PIN, newId());
    await expect(api.disarm(event.id, PIN, newId())).rejects.toMatchObject({ status: 409, code: 'EVENT_ENDED' });
    await until(app.help.getState, (state) => state.phase === 'idle');
  } finally {
    app.dispose();
  }
});

describe('answering a call', () => {
  from02('goes from a rough area to the exact place to nothing', async () => {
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
    await expect(person(11).api.getAlert(event.id)).rejects.toMatchObject({ status: 404 });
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

from02('makes friends, lets them see more, and cuts them off when blocked', async () => {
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

from02('runs the whole app logic: one phone calls, the other goes there', async () => {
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
