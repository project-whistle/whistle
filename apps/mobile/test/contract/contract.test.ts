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
    const clock = await person(7).api.getLocationClock();
    expect(clock).toMatchObject({ time_anchor: expect.any(String), expires_in_ms: 60_000 });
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
      await caller.api.updateLocation(event.id, 1, await caller.at(here), newId());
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

  from02('counts positions one by one, and a repeated one once', async () => {
    const [caller, helper] = people();
    const { updateLocation, getLocationState } = caller.api;
    const { id } = await caller.call('help_now', null);
    await helper.standAt(here);
    expect(await getLocationState(id)).toEqual({ accepted_seq: 0, location_status: 'unavailable' });
    const sample = await caller.at(nearby);
    await expect(updateLocation(id, 2, sample, newId())).rejects.toMatchObject(STALE);
    const key = newId();
    const accepted = { accepted_seq: 1, location_status: 'fresh' };
    expect(await updateLocation(id, 1, sample, key)).toEqual(accepted);
    const { revision } = await caller.api.getEvent(id);
    expect(await updateLocation(id, 1, sample, key)).toEqual(accepted);
    expect((await caller.api.getEvent(id)).revision).toBe(revision);
    await expect(updateLocation(id, 1, sample, newId())).rejects.toMatchObject(STALE);
    await expect(updateLocation(id, 3, sample, newId())).rejects.toMatchObject(STALE);
    // The same request with other content is a mistake.
    await expect(updateLocation(id, 2, sample, key)).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(helper.api.getLocationState(id)).rejects.toMatchObject({ status: 404 });

    // Several phones at the same moment: exactly one is next.
    const next = await caller.at(nearby);
    const race = await Promise.allSettled([1, 2, 3, 4].map(() => updateLocation(id, 2, next, newId())));
    expect(race.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    expect((await helper.api.respond(id, null, newId())).exact).toMatchObject(nearby);

    await caller.api.disarm(id, PIN, newId());
    await expect(updateLocation(id, 3, next, newId())).rejects.toMatchObject({ code: 'EVENT_ENDED' });
    await expect(getLocationState(id)).rejects.toMatchObject({ code: 'EVENT_ENDED' });
    await helper.api.leaveSquare(newId());
  });

  from02('lets two phones of one person take turns, also after a restart', async () => {
    const caller = person(7);
    const first = caller.launch();
    let apps = [first];
    try {
      first.help.press('need_help');
      await until(first.help.getState, (s) => s.phase === 'active' && s.event.location_status === 'fresh');
      const { id } = (first.help.getState() as { event: { id: string } }).event;
      const second = caller.launch();
      apps.push(second);
      second.setForeground(true);
      await until(second.help.getState, (s) => s.phase === 'active');
      const before = (await caller.api.getLocationState(id)).accepted_seq;
      await until(() => caller.api.getLocationState(id), (s) => s.accepted_seq >= before + 3, 40_000);
      first.dispose();
      apps = [second];
      const now = (await caller.api.getLocationState(id)).accepted_seq;
      await until(() => caller.api.getLocationState(id), (s) => s.accepted_seq > now, 20_000);
      expect(second.help.getState()).toMatchObject({ phase: 'active', locationIssue: null });
      second.help.openDisarm();
      await second.help.submitPin(PIN);
      expect(second.help.getState().phase).toBe('idle');
    } finally {
      apps.forEach((app) => app.dispose());
    }
  }, 90_000);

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

from02('limits how often the time is asked for, and a call gets through all the same', async () => {
  const { api, launch } = person(3);
  const asks = await Promise.allSettled(Array.from({ length: 31 }, () => api.getLocationClock()));
  const refused = asks.filter((ask) => ask.status === 'rejected');
  expect(refused.length).toBeGreaterThan(0);
  expect(refused[0]!.reason).toMatchObject({ status: 429, retryAfterS: 60 });
  const app = launch();
  try {
    app.help.press('need_help');
    const state = await until(app.help.getState, (now) => now.phase === 'active');
    expect(state).toMatchObject({ event: { location_status: 'unavailable', notification_state: 'unconfirmed' } });
    app.help.openDisarm();
    await app.help.submitPin(PIN);
    expect(app.help.getState().phase).toBe('idle');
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
  // Not in contract 0.2 yet. The app says so instead of pretending.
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

describe('when things go wrong on the way to the backend', () => {
  const isCall = (r: { method: string; path: string }) => r.method === 'POST' && r.path === '/events';
  const isPosition = (r: { method: string; path: string }) => r.method === 'PUT' && r.path.endsWith('/location');
  const isActive = (app: ReturnType<ReturnType<typeof person>['launch']>) =>
    until(app.help.getState, (state) => state.phase === 'active');

  from02('makes one call out of many tries, and never changes what it repeats', async () => {
    const [caller, helper] = [person(7), person(6)];
    await helper.standAt(here);
    caller.breakNext(isCall, 'request_lost', 'unavailable', 'reply_lost');
    const app = caller.launch();
    try {
      app.help.press('help_now');
      await isActive(app);
      const tries = caller.requests.filter(isCall);
      expect(tries).toHaveLength(4);
      expect(new Set(tries.map((r) => JSON.stringify([r.idempotencyKey, r.body]))).size).toBe(1);
      const alerts = await until(helper.api.getAlerts, (all) => all.length > 0);
      expect(alerts).toHaveLength(1);
      app.help.openDisarm();
      await app.help.submitPin(PIN);
      // Repeated after the end, it still is that one call and not a new one.
      const again = await caller.api.createEvent(tries[0]!.body as never, tries[0]!.idempotencyKey!);
      expect(again).toMatchObject({ id: alerts[0]!.id, status: 'ended' });
      expect(await caller.api.getActiveEvent()).toBeNull();
    } finally {
      app.dispose();
      await helper.api.leaveSquare(newId());
    }
  });

  from02.each(['reply_lost', 'request_lost'] as const)('repeats a position exactly after: %s', async (fault) => {
    const caller = person(7);
    let located = false;
    const app = caller.launch(undefined, () => located);
    caller.breakNext(isPosition, fault);
    try {
      app.help.press('need_help');
      const { event } = (await isActive(app)) as { event: { id: string } };
      located = true;
      await until(app.help.getState, (s) => s.phase === 'active' && s.locationIssue === 'unconfirmed');
      await until(app.help.getState, (s) => s.phase === 'active' && s.locationIssue === null);
      const [first, again, next] = caller.requests.filter(isPosition);
      expect(again).toEqual(first);
      expect(next!.body).toMatchObject({ seq: 2 });
      expect(await caller.api.getLocationState(event.id)).toEqual({ accepted_seq: 2, location_status: 'fresh' });
      app.help.openDisarm();
      await app.help.submitPin(PIN);
    } finally {
      app.dispose();
    }
  });

  from02('goes on when the time of day is changed during the call', async () => {
    const caller = person(7);
    let wrongBy = 0;
    const app = caller.launch(() => wrongBy);
    try {
      app.help.press('need_help');
      const { event } = (await isActive(app)) as { event: { id: string } };
      for (const jump of [24 * 3600_000, -24 * 3600_000]) {
        wrongBy = jump;
        const { accepted_seq } = await caller.api.getLocationState(event.id);
        const grown = (state: { accepted_seq: number }) => state.accepted_seq > accepted_seq;
        const state = await until(() => caller.api.getLocationState(event.id), grown, 25_000);
        expect(state.location_status).toBe('fresh');
        expect(app.help.getState()).toMatchObject({ phase: 'active', connected: true, locationIssue: null });
      }
      app.help.openDisarm();
      await app.help.submitPin(PIN);
    } finally {
      app.dispose();
    }
  }, 90_000);

  from02('forgets the position of a friend when blocked, when signed out and in the background', async () => {
    const [me, friend] = [person(10), person(13)];
    const { code } = await me.api.createInvite(newId());
    await friend.api.requestFriend(code, newId());
    const [request] = await me.api.getFriendRequests();
    await me.api.decideRequest(request!.id, 'accept', newId());
    const [listed] = await me.api.getFriends();
    await me.use('A');
    const app = friend.launch();
    const open = () => app.alerts.getState().open;
    const sees = () => until(open, (now) => now?.alert.exact != null);
    const event = await me.call('need_help', null);
    const keepLocated = async () => {
      const { accepted_seq } = await me.api.getLocationState(event.id);
      await me.api.updateLocation(event.id, accepted_seq + 1, await me.at(nearby), newId());
    };
    const nothing = { alert: { exact: null, approx: null }, route: null };
    try {
      await until(() => friend.requests.map((r) => r.path), (paths) => paths.includes('/me/presence'));
      await keepLocated();
      const { items } = await until(app.alerts.getState, (state) => state.items.length > 0);
      app.alerts.open(items[0]!.alert.id);
      await sees();
      app.setForeground(false);
      expect(open()).toMatchObject(nothing);
      app.setForeground(true);
      expect(open()).toMatchObject(nothing);
      await sees();

      const { token } = friend.session;
      friend.session.token = 'expired';
      await until(open, (now) => now?.alert.exact === null);
      expect(open()).toMatchObject({ ...nothing, navigating: false, over: null });
      friend.session.token = token;
      await sees();

      await me.api.changeFriend(listed!.id, { blocked: true }, newId());
      await until(open, (now) => now?.over === 'no_access');
      expect(open()).toMatchObject({ ...nothing, navigating: false });
    } finally {
      app.dispose();
      await me.api.disarm(event.id, PIN, newId());
      await me.api.deleteFriend(listed!.id, newId());
      await me.use('B');
    }
  }, 90_000);

  from02('tells friends and strangers in mode AB, and nobody in mode A without friends', async () => {
    const [caller, helper] = [person(9), person(6)];
    await helper.standAt(here);
    await caller.use('A');
    const alone = await caller.call('need_help', nearby);
    await sleep(2_500);
    expect(await caller.api.getEvent(alone.id)).toMatchObject({ radius_mi: null, responder_count: 0 });
    expect(await helper.api.getAlerts()).toHaveLength(0);
    await caller.api.disarm(alone.id, PIN, newId());
    await caller.use('AB');
    const both = await caller.call('need_help', nearby);
    await until(helper.api.getAlerts, (alerts) => alerts.length > 0);
    await caller.api.disarm(both.id, PIN, newId());
    await caller.use('B');
    await helper.api.leaveSquare(newId());
  });
});
